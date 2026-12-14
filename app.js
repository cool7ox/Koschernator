(() => {
  'use strict';

  /* ==========================================================================
     1. Zustand & Konstanten
     ========================================================================== */
  const state = {
    imageLoaded: false,
    imageName: '',
    sourceKind: 'upload', // 'upload' | 'sample'
    sampleKey: null,
    mobilenetPromise: null,
    visionResult: null,
    currentStepIndex: 0,
    answers: {
      category: null,   // 'meat' | 'dairy' | 'fish' | 'parve'
      separation: null, // 'separated' | 'mixed' | 'unsure'
      species: null,    // 'kosher_species' | 'non_kosher' | 'unsure'
      hechscher: null   // 'yes' | 'no' | 'unsure'
    },
    lastFocusedElement: null
  };

  const VISION_DICTIONARY = [
    { match: ['cheeseburger'], label: 'Cheeseburger', hintCategory: 'meat' },
    { match: ['hamburger', 'burger'], label: 'Burger / Fleischgericht', hintCategory: 'meat' },
    { match: ['hotdog', 'hot dog'], label: 'Würstchen im Brötchen', hintCategory: 'meat' },
    { match: ['pizza'], label: 'Pizza', hintCategory: 'dairy' },
    { match: ['steak', 'meat', 'beef', 'pork', 'bacon', 'rib', 'rotisserie', 'chicken'], label: 'Fleischgericht', hintCategory: 'meat' },
    { match: ['ice cream', 'milk', 'cheese', 'yogurt', 'butter', 'cream'], label: 'Milchprodukt / Käse / Eis', hintCategory: 'dairy' },
    { match: ['salmon', 'trout', 'fish', 'tuna', 'sushi'], label: 'Fischgericht', hintCategory: 'fish' },
    { match: ['lobster', 'crab', 'shrimp', 'prawn', 'crayfish', 'oyster', 'clam'], label: 'Schalen-/Krustentiere', hintCategory: 'fish' },
    { match: ['bagel', 'pretzel', 'bread', 'loaf', 'bakery', 'dough', 'croissant', 'challah'], label: 'Backware / Brot', hintCategory: 'parve' },
    { match: ['apple', 'banana', 'orange', 'lemon', 'strawberry', 'pineapple', 'broccoli', 'cauliflower', 'salad', 'cucumber', 'tomato', 'mushroom', 'corn', 'carrot', 'soup'], label: 'Obst / Gemüse / Pflanzlich', hintCategory: 'parve' },
    { match: ['plate', 'bowl', 'dining table', 'restaurant', 'tray', 'cup'], label: 'Gedeckter Teller / Speise', hintCategory: null }
  ];

  /* ==========================================================================
     2. DOM-Referenzen
     ========================================================================== */
  const els = {
    dropZone: document.getElementById('drop-zone'),
    fileInputLibrary: document.getElementById('file-input-library'),
    fileInputCamera: document.getElementById('file-input-camera'),
    chooseFileBtn: document.getElementById('choose-file-btn'),
    cameraCaptureBtn: document.getElementById('camera-capture-btn'),
    sampleButtons: document.querySelectorAll('.btn-sample'),
    uploadError: document.getElementById('upload-error'),
    previewWrapper: document.getElementById('preview-wrapper'),
    previewFilename: document.getElementById('preview-filename'),
    previewCanvas: document.getElementById('preview-canvas'),
    changeImageBtn: document.getElementById('change-image-btn'),

    analysisSection: document.getElementById('analysis-section'),
    analysisLoading: document.getElementById('analysis-loading'),
    analysisResult: document.getElementById('analysis-result'),
    visionEngineTag: document.getElementById('vision-engine-tag'),
    visionHeadline: document.getElementById('vision-headline'),
    visionDetail: document.getElementById('vision-detail'),
    visionTagsContainer: document.getElementById('vision-tags-container'),
    startDialogBtn: document.getElementById('start-dialog-btn'),

    dialogSection: document.getElementById('dialog-section'),
    stepCounterText: document.getElementById('step-counter-text'),
    dialogProgressbar: document.getElementById('dialog-progressbar'),
    dialogProgressFill: document.getElementById('dialog-progress-fill'),
    visionContextBanner: document.getElementById('vision-context-banner'),
    visionContextText: document.getElementById('vision-context-text'),
    kaschrutForm: document.getElementById('kaschrut-form'),
    questionStage: document.getElementById('question-stage'),
    questionError: document.getElementById('question-error'),
    prevQuestionBtn: document.getElementById('prev-question-btn'),
    nextQuestionBtn: document.getElementById('next-question-btn'),

    resultSection: document.getElementById('result-section'),
    verdictCard: document.getElementById('verdict-card'),
    verdictIcon: document.getElementById('verdict-icon'),
    verdictKicker: document.getElementById('verdict-kicker'),
    verdictTitle: document.getElementById('verdict-title'),
    verdictLead: document.getElementById('verdict-lead'),
    verdictReasons: document.getElementById('verdict-reasons'),
    halachaRulesList: document.getElementById('halacha-rules-list'),
    resultThumbCanvas: document.getElementById('result-thumb-canvas'),
    answersSummaryList: document.getElementById('answers-summary-list'),
    editAnswersBtn: document.getElementById('edit-answers-btn'),
    restartBtn: document.getElementById('restart-btn'),

    modal: document.getElementById('ai-reflection-modal'),
    modalDialog: document.querySelector('#ai-reflection-modal .modal-dialog'),
    openAiModalBtn: document.getElementById('open-ai-modal-btn'),
    openAiModalResultBtn: document.getElementById('open-ai-modal-result-btn'),
    closeModalBtn: document.getElementById('close-modal-btn'),
    modalConfirmBtn: document.getElementById('modal-confirm-btn'),
    inlineModalTriggers: document.querySelectorAll('[data-open-modal="ai"]')
  };

  /* ==========================================================================
     3. Hilfsfunktionen
     ========================================================================== */
  function showError(targetEl, message) {
    targetEl.textContent = message;
    targetEl.hidden = false;
  }

  function clearError(targetEl) {
    targetEl.textContent = '';
    targetEl.hidden = true;
  }

  function scrollToSection(sectionEl) {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    sectionEl.scrollIntoView({
      behavior: prefersReduced ? 'auto' : 'smooth',
      block: 'start'
    });
  }

  function resetWorkflowAnswers() {
    state.currentStepIndex = 0;
    state.answers = {
      category: null,
      separation: null,
      species: null,
      hechscher: null
    };
    clearError(els.questionError);
  }

  function drawImageToCanvas(sourceCanvasOrImg, targetCanvas, maxWidth = 840, maxHeight = 520) {
    const srcW = sourceCanvasOrImg.naturalWidth || sourceCanvasOrImg.width || 640;
    const srcH = sourceCanvasOrImg.naturalHeight || sourceCanvasOrImg.height || 420;
    const ratio = Math.min(maxWidth / srcW, maxHeight / srcH, 1);
    const drawW = Math.max(1, Math.round(srcW * ratio));
    const drawH = Math.max(1, Math.round(srcH * ratio));

    targetCanvas.width = drawW;
    targetCanvas.height = drawH;

    const ctx = targetCanvas.getContext('2d');
    ctx.clearRect(0, 0, drawW, drawH);
    ctx.drawImage(sourceCanvasOrImg, 0, 0, drawW, drawH);
  }

  function copyPreviewToThumbnail() {
    const src = els.previewCanvas;
    const dest = els.resultThumbCanvas;
    if (!src.width || !src.height) return;

    const destW = 240;
    const destH = 180;
    dest.width = destW;
    dest.height = destH;

    const ctx = dest.getContext('2d');
    ctx.fillStyle = '#0E1B2B';
    ctx.fillRect(0, 0, destW, destH);

    const scale = Math.min(destW / src.width, destH / src.height);
    const w = src.width * scale;
    const h = src.height * scale;
    const x = (destW - w) / 2;
    const y = (destH - h) / 2;
    ctx.drawImage(src, x, y, w, h);
  }

  /* ==========================================================================
     4. Beispiel-Gerichte auf Canvas (100 % lokal, keine externen Bild-URLs)
     ========================================================================== */
  function drawRoundedRect(ctx, x, y, width, height, radius) {
    const r = Math.min(radius, width / 2, height / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + width - r, y);
    ctx.quadraticCurveTo(x + width, y, x + width, y + r);
    ctx.lineTo(x + width, y + height - r);
    ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
    ctx.lineTo(x + r, y + height);
    ctx.quadraticCurveTo(x, y + height, x, y + height - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function createSampleCanvas(sampleKey) {
    const canvas = document.createElement('canvas');
    canvas.width = 720;
    canvas.height = 480;
    const ctx = canvas.getContext('2d');

    // Tischhintergrund
    const bgGrad = ctx.createLinearGradient(0, 0, 720, 480);
    bgGrad.addColorStop(0, '#EDF2F8');
    bgGrad.addColorStop(1, '#DCE5F2');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, 720, 480);

    // Teller
    ctx.save();
    ctx.shadowColor = 'rgba(14, 38, 69, 0.16)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 10;
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.ellipse(360, 250, 215, 165, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = '#D49B27';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(360, 250, 185, 140, 0, 0, Math.PI * 2);
    ctx.stroke();

    if (sampleKey === 'cheeseburger') {
      // Unteres Brötchen
      ctx.fillStyle = '#D99B4E';
      drawRoundedRect(ctx, 235, 290, 250, 46, 20);
      ctx.fill();
      // Rindfleisch-Patty
      ctx.fillStyle = '#5C2C1D';
      drawRoundedRect(ctx, 225, 252, 270, 42, 16);
      ctx.fill();
      // Geschmolzener Käse
      ctx.fillStyle = '#F6C23E';
      ctx.beginPath();
      ctx.moveTo(232, 240);
      ctx.lineTo(488, 240);
      ctx.lineTo(465, 274);
      ctx.lineTo(395, 252);
      ctx.lineTo(355, 282);
      ctx.lineTo(295, 252);
      ctx.lineTo(245, 272);
      ctx.closePath();
      ctx.fill();
      // Salat & Tomate
      ctx.fillStyle = '#3B9C52';
      drawRoundedRect(ctx, 232, 224, 256, 18, 9);
      ctx.fill();
      ctx.fillStyle = '#D6453A';
      drawRoundedRect(ctx, 250, 208, 220, 18, 9);
      ctx.fill();
      // Oberes Brötchen + Sesam
      ctx.fillStyle = '#E0A354';
      ctx.beginPath();
      ctx.arc(360, 208, 125, Math.PI, 0, false);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#FFF5D6';
      [[300, 150], [340, 130], [385, 138], [420, 158], [355, 168], [315, 180], [405, 180]].forEach(([sx, sy]) => {
        ctx.beginPath();
        ctx.ellipse(sx, sy, 6, 3.2, 0.4, 0, Math.PI * 2);
        ctx.fill();
      });
    } else if (sampleKey === 'salmon') {
      // Zitronenscheibe
      ctx.fillStyle = '#F2CF4A';
      ctx.beginPath();
      ctx.arc(470, 210, 36, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFF7CE';
      ctx.beginPath();
      ctx.arc(470, 210, 28, 0, Math.PI * 2);
      ctx.fill();
      // Lachsfilet
      ctx.fillStyle = '#E8734A';
      drawRoundedRect(ctx, 245, 195, 200, 105, 24);
      ctx.fill();
      // Lachs-Maserung
      ctx.strokeStyle = '#FFD3C2';
      ctx.lineWidth = 4;
      [275, 310, 345, 380, 415].forEach((lx) => {
        ctx.beginPath();
        ctx.moveTo(lx, 204);
        ctx.quadraticCurveTo(lx + 10, 248, lx - 6, 292);
        ctx.stroke();
      });
      // Beilage (Brokkoli / Kräuter)
      ctx.fillStyle = '#2E8548';
      [[255, 315], [285, 325], [315, 316], [435, 305], [462, 316]].forEach(([bx, by]) => {
        ctx.beginPath();
        ctx.arc(bx, by, 18, 0, Math.PI * 2);
        ctx.fill();
      });
    } else {
      // Geflochtene Challa & Obst (Parve)
      ctx.fillStyle = '#D9963B';
      [285, 335, 385, 435].forEach((cx, idx) => {
        ctx.beginPath();
        ctx.ellipse(cx, idx % 2 === 0 ? 225 : 235, 44, 30, 0.25, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.fillStyle = '#F2C166';
      [300, 355, 410].forEach((cx) => {
        ctx.beginPath();
        ctx.ellipse(cx, 224, 30, 18, -0.2, 0, Math.PI * 2);
        ctx.fill();
      });
      // Roter Apfel & Trauben
      ctx.fillStyle = '#C93A3A';
      ctx.beginPath();
      ctx.arc(285, 305, 28, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3B8A4E';
      ctx.beginPath();
      ctx.ellipse(295, 275, 12, 6, -0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#6A3E8F';
      [[385, 300], [408, 300], [397, 318], [420, 318], [408, 334]].forEach(([gx, gy]) => {
        ctx.beginPath();
        ctx.arc(gx, gy, 12, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    return canvas;
  }

  /* ==========================================================================
     5. Bild-Upload & Vorschau-Handling
     ========================================================================== */
  function handleUploadedFile(file) {
    clearError(els.uploadError);

    if (!file) return;
    const isImageType = file.type.startsWith('image/') || /\.(jpe?g|png|gif|webp|bmp|heic|heif)$/i.test(file.name);
    if (!isImageType) {
      showError(els.uploadError, 'Bitte wähle eine gültige Bilddatei aus (z. B. JPG, PNG oder WebP).');
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      drawImageToCanvas(img, els.previewCanvas);
      state.imageLoaded = true;
      state.imageName = file.name || 'Aufgenommenes Foto';
      state.sourceKind = 'upload';
      state.sampleKey = null;

      els.previewFilename.textContent = state.imageName;
      els.previewCanvas.setAttribute('aria-label', `Vorschau von ${state.imageName}`);
      els.previewWrapper.hidden = false;

      startStep2Analysis();
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      showError(
        els.uploadError,
        'Dieses Bildformat konnte im Browser nicht geladen werden (Tipp für Apple-Geräte: Bitte als JPG oder PNG aufnehmen/exportieren).'
      );
    };

    img.src = objectUrl;
  }

  function loadSampleDish(sampleKey, displayName) {
    clearError(els.uploadError);
    const sampleCanvas = createSampleCanvas(sampleKey);
    drawImageToCanvas(sampleCanvas, els.previewCanvas);

    state.imageLoaded = true;
    state.imageName = `Beispiel: ${displayName}`;
    state.sourceKind = 'sample';
    state.sampleKey = sampleKey;

    els.previewFilename.textContent = state.imageName;
    els.previewCanvas.setAttribute('aria-label', `Beispielbild: ${displayName}`);
    els.previewWrapper.hidden = false;

    startStep2Analysis();
  }

  /* ==========================================================================
     6. Schritt 2: Lokale KI-Voranalyse (TensorFlow.js MobileNet + Fallback)
     ========================================================================== */
  function getMobilenetModel() {
    if (!window.mobilenet || typeof window.mobilenet.load !== 'function') {
      return Promise.resolve(null);
    }
    if (!state.mobilenetPromise) {
      state.mobilenetPromise = window.mobilenet.load({ version: 2, alpha: 0.5 }).catch(() => null);
    }
    return state.mobilenetPromise;
  }

  function mapPredictionsToGerman(predictions) {
    if (!Array.isArray(predictions) || predictions.length === 0) return [];

    return predictions.slice(0, 3).map((pred) => {
      const rawLower = String(pred.className || '').toLowerCase();
      const matched = VISION_DICTIONARY.find((entry) =>
        entry.match.some((kw) => rawLower.includes(kw))
      );
      const shortRaw = pred.className.split(',')[0];
      return {
        label: matched ? matched.label : shortRaw,
        rawLabel: shortRaw,
        probability: Math.round((pred.probability || 0) * 100),
        hintCategory: matched ? matched.hintCategory : null
      };
    });
  }

  function getSampleFallbackVision(sampleKey) {
    const map = {
      cheeseburger: {
        headline: 'Bild erkannt: Gericht/Speise (Burger mit Käsebelag)',
        detail: 'Die lokale Vorschau erkennt typische Merkmale eines belegten Burgers. Ob darin Rind, Schwein oder ein veganer Ersatz steckt, kann ein Bild allein nicht beweisen.',
        tags: [
          { label: 'Gericht / Speise', probability: 94 },
          { label: 'Burger-Form', probability: 88 }
        ],
        hintCategory: 'meat'
      },
      salmon: {
        headline: 'Bild erkannt: Gericht/Speise (Fischfilet mit Beilage)',
        detail: 'Die lokale Vorschau erkennt eine Speise auf einem Teller mit fischähnlicher Textur. Ob der Fisch Schuppen und Flossen hat, prüfst du im nächsten Schritt.',
        tags: [
          { label: 'Fischgericht', probability: 92 },
          { label: 'Teller / Beilage', probability: 85 }
        ],
        hintCategory: 'fish'
      },
      challah: {
        headline: 'Bild erkannt: Gericht/Speise (Gebäck & Obst)',
        detail: 'Die lokale Vorschau erkennt helles Gebäck sowie frische Früchte. Ob das Gebäck mit Butter/Milch oder rein pflanzlich (Parve) gebacken wurde, klärt der Dialog.',
        tags: [
          { label: 'Backware / Zopf', probability: 91 },
          { label: 'Frisches Obst', probability: 87 }
        ],
        hintCategory: 'parve'
      }
    };
    return map[sampleKey] || null;
  }

  async function runLocalVisionAnalysis() {
    const minDelay = new Promise((resolve) => setTimeout(resolve, 900));

    let aiPredictions = null;
    if (state.sourceKind === 'upload') {
      const timeout = new Promise((resolve) => setTimeout(() => resolve(null), 5500));
      const classifyTask = (async () => {
        const model = await getMobilenetModel();
        if (!model) return null;
        return model.classify(els.previewCanvas, 4);
      })().catch(() => null);

      const [preds] = await Promise.all([Promise.race([classifyTask, timeout]), minDelay]);
      aiPredictions = preds;
    } else {
      await minDelay;
    }

    if (aiPredictions && aiPredictions.length > 0) {
      const mapped = mapPredictionsToGerman(aiPredictions);
      const top = mapped[0];
      return {
        engineLabel: 'TensorFlow.js MobileNet (Lokal im Browser)',
        headline: `Bild erkannt: Gericht/Speise (${top.label})`,
        detail: 'Das neuronale Netz im Browser hat visuelle Objektmerkmale erkannt. Für eine echte Kaschrut-Aussage fehlen jedoch alle Angaben zu Zutaten, Schlachtung, Geschirr und Zertifizierung.',
        tags: mapped,
        hintCategory: mapped.find((m) => m.hintCategory)?.hintCategory || null
      };
    }

    if (state.sourceKind === 'sample' && state.sampleKey) {
      const sampleVision = getSampleFallbackVision(state.sampleKey);
      if (sampleVision) {
        return {
          engineLabel: 'Lokale Voranalyse (Beispiel-Modus)',
          ...sampleVision
        };
      }
    }

    return {
      engineLabel: 'Lokale Bild-Voranalyse (Offline-Fallback)',
      headline: 'Bild erkannt: Gericht/Speise',
      detail: 'Dein Foto wurde lokal auf das Canvas geladen und für den geführten Kaschrut-Check vorbereitet. Da reine Bilderkennung ohnehin keine Halacha-Prüfung ersetzen kann, starten wir direkt mit den gezielten Fragen.',
      tags: [
        { label: 'Gericht / Speise', probability: 100 },
        { label: 'Lokale Vorschau aktiv', probability: 100 }
      ],
      hintCategory: null
    };
  }

  async function startStep2Analysis() {
    resetWorkflowAnswers();
    els.dialogSection.hidden = true;
    els.resultSection.hidden = true;
    els.analysisSection.hidden = false;
    els.analysisLoading.hidden = false;
    els.analysisResult.hidden = true;

    scrollToSection(els.analysisSection);

    const vision = await runLocalVisionAnalysis();
    state.visionResult = vision;

    els.visionEngineTag.textContent = vision.engineLabel;
    els.visionHeadline.textContent = vision.headline;
    els.visionDetail.textContent = vision.detail;

    els.visionTagsContainer.innerHTML = '';
    vision.tags.forEach((tag) => {
      const chip = document.createElement('span');
      chip.className = 'vision-chip';
      const textNode = document.createTextNode(`${tag.label} `);
      const score = document.createElement('span');
      score.className = 'vision-chip-score';
      score.textContent = `${tag.probability}%`;
      chip.appendChild(textNode);
      chip.appendChild(score);
      els.visionTagsContainer.appendChild(chip);
    });

    els.analysisLoading.hidden = true;
    els.analysisResult.hidden = false;
  }

  /* ==========================================================================
     7. Schritt 3: Interaktiver Kaschrut-Entscheidungsbaum
     ========================================================================== */
  function getActiveQuestions() {
    const questions = [
      {
        id: 'category',
        legend: '1. Kategorie-Check: Zu welcher Hauptgruppe gehört die Speise?',
        help: 'Die jüdischen Speisegesetze unterscheiden zwischen Fleischig (Basari), Milchig (Chalawi), Fisch und Neutral (Parve).',
        options: [
          {
            value: 'meat',
            badge: '🥩',
            title: 'Fleisch (Fleischig / Basari)',
            desc: 'Säugetierfleisch, Geflügel, Wurst, Fleischbrühe oder Gerichte mit Fleischbestandteilen.'
          },
          {
            value: 'dairy',
            badge: '🧀',
            title: 'Milchprodukte (Milchig / Chalawi)',
            desc: 'Käse, Butter, Sahne, Joghurt, Milchschokolade oder Cremesoßen.'
          },
          {
            value: 'fish',
            badge: '🐟',
            title: 'Fisch & Meerestiere',
            desc: 'Fischfilet, Sushi, Lachs oder auch Meeresfrüchte wie Garnelen und Muscheln.'
          },
          {
            value: 'parve',
            badge: '🥗',
            title: 'Pflanzlich / Neutral (Parve)',
            desc: 'Obst, Gemüse, Getreide, Brot, Nudeln oder Eier – ohne Fleisch- und Milchzusätze.'
          }
        ]
      },
      {
        id: 'separation',
        legend: '2. Trennungs-Check: Wurden milchige und fleischige Zutaten kombiniert?',
        help: 'Eine Grundregel der Tora verbietet es, Fleisch und Milch gemeinsam zu kochen oder zu essen.',
        options: [
          {
            value: 'separated',
            badge: '✓',
            title: 'Nein, strikt getrennt',
            desc: 'Es enthält ausschließlich eine Kategorie (z. B. nur fleischig, nur milchig oder rein parve/Fisch).'
          },
          {
            value: 'mixed',
            badge: '✕',
            title: 'Ja, Milch & Fleisch kombiniert',
            desc: 'Z. B. Käse auf Rindfleisch (Cheeseburger), Sahnesoße zum Hähnchen oder Fleisch in Butter gebraten.'
          },
          {
            value: 'unsure',
            badge: '?',
            title: 'Unsicher / versteckte Zutaten möglich',
            desc: 'Fertigsoße, unbekannte Brühe, Backfett oder Restaurantküche ohne klare Auskunft.'
          }
        ]
      }
    ];

    if (state.answers.category === 'meat') {
      questions.push({
        id: 'species',
        legend: '3. Tierarten-Check (Fleisch): Welche Tierart wurde verwendet?',
        help: 'Bei Landsäugetieren verlangt die Tora zwei Merkmale: gespaltene Hufe (Paarhufer) UND Wiederkäuer.',
        options: [
          {
            value: 'kosher_species',
            badge: '🐄',
            title: 'Paarhufer & Wiederkäuer oder koscheres Geflügel',
            desc: 'Z. B. Rind, Lamm/Schaf, Ziege sowie Huhn, Pute, Gans oder Ente.'
          },
          {
            value: 'non_kosher',
            badge: '🚫',
            title: 'Nicht-koschere Tierart',
            desc: 'Z. B. Schwein (kein Wiederkäuer), Hase/Kaninchen oder Pferd.'
          },
          {
            value: 'unsure',
            badge: '?',
            title: 'Unbekannte Tierart / Mischfleisch',
            desc: 'Z. B. nicht deklariertes Hackfleisch, Wurstaufschnitt oder Gelatine unbekannter Herkunft.'
          }
        ]
      });
    } else if (state.answers.category === 'fish') {
      questions.push({
        id: 'species',
        legend: '3. Tierarten-Check (Fisch): Hat das Wassertier Flossen UND Schuppen?',
        help: 'Wassertiere gelten nach der Halacha nur als koscher, wenn sie eindeutig sowohl Flossen als auch ablösbare Schuppen besitzen.',
        options: [
          {
            value: 'kosher_species',
            badge: '🐟',
            title: 'Ja, Flossen und Schuppen vorhanden',
            desc: 'Z. B. Lachs, Forelle, Karpfen, Thunfisch, Hering oder Kabeljau.'
          },
          {
            value: 'non_kosher',
            badge: '🦐',
            title: 'Nein (z. B. Meeresfrüchte oder schuppenloser Fisch)',
            desc: 'Z. B. Garnelen, Hummer, Muscheln, Tintenfisch, Aal, Hai oder Wels.'
          },
          {
            value: 'unsure',
            badge: '?',
            title: 'Unklar / verarbeitetes Produkt',
            desc: 'Z. B. Surimi, Fischstäbchen oder Fischsoße ohne Angabe der genauen Fischart.'
          }
        ]
      });
    }

    const hechscherStepNumber = questions.length + 1;
    questions.push({
      id: 'hechscher',
      legend: `${hechscherStepNumber}. Hechscher- & Siegel-Check: Gibt es eine koschere Zertifizierung?`,
      help: 'Ein Hechscher bestätigt die Prüfung von Zutaten, Zusatzstoffen (z. B. Lab oder Gelatine), Schlachtung (Schechita) und Küchenausstattung.',
      options: [
        {
          value: 'yes',
          badge: '🏅',
          title: 'Ja, offizieller Hechscher / koschere Küche',
          desc: 'Die Verpackung trägt ein anerkanntes Koscher-Siegel oder stammt aus einer zertifizierten koscheren Küche.'
        },
        {
          value: 'no',
          badge: '⚠️',
          title: 'Nein, kein Koscher-Siegel',
          desc: 'Normales Supermarktprodukt ohne Hechscher oder herkömmliche Küche/Gastronomie.'
        },
        {
          value: 'unsure',
          badge: '?',
          title: 'Unsicher / Verpackung nicht sichtbar',
          desc: 'Z. B. unverpackt serviertes Gericht oder fehlende Information über Herkunft und Töpfe.'
        }
      ]
    });

    return questions;
  }

  function renderCurrentQuestion() {
    const questions = getActiveQuestions();
    if (state.currentStepIndex >= questions.length) {
      state.currentStepIndex = questions.length - 1;
    }

    const question = questions[state.currentStepIndex];
    const total = questions.length;
    const currentNum = state.currentStepIndex + 1;

    els.stepCounterText.textContent = `Frage ${currentNum} von ${total}`;
    els.dialogProgressbar.setAttribute('aria-valuemax', String(total));
    els.dialogProgressbar.setAttribute('aria-valuenow', String(currentNum));
    els.dialogProgressFill.style.width = `${Math.round((currentNum / total) * 100)}%`;

    if (state.visionResult) {
      els.visionContextBanner.hidden = false;
      els.visionContextText.textContent = state.visionResult.headline;
    } else {
      els.visionContextBanner.hidden = true;
    }

    const fieldset = document.createElement('fieldset');
    fieldset.className = 'question-fieldset';

    const legend = document.createElement('legend');
    legend.className = 'question-legend';
    legend.textContent = question.legend;
    fieldset.appendChild(legend);

    const help = document.createElement('p');
    help.className = 'question-help';
    help.textContent = question.help;
    fieldset.appendChild(help);

    const grid = document.createElement('div');
    grid.className = 'options-grid';

    const selectedVal = state.answers[question.id];

    question.options.forEach((opt) => {
      const label = document.createElement('label');
      label.className = 'option-card';
      if (selectedVal === opt.value) {
        label.classList.add('is-selected');
      }

      const input = document.createElement('input');
      input.type = 'radio';
      input.name = question.id;
      input.value = opt.value;
      input.checked = selectedVal === opt.value;

      input.addEventListener('change', () => {
        clearError(els.questionError);
        const previousCategory = state.answers.category;
        state.answers[question.id] = opt.value;

        if (question.id === 'category' && previousCategory !== opt.value) {
          state.answers.species = null;
        }

        grid.querySelectorAll('.option-card').forEach((card) => card.classList.remove('is-selected'));
        label.classList.add('is-selected');
      });

      const topRow = document.createElement('div');
      topRow.className = 'option-top';

      const badge = document.createElement('span');
      badge.className = 'option-badge';
      badge.setAttribute('aria-hidden', 'true');
      badge.textContent = opt.badge;

      const checkCircle = document.createElement('span');
      checkCircle.className = 'option-check';
      checkCircle.setAttribute('aria-hidden', 'true');

      topRow.appendChild(badge);
      topRow.appendChild(checkCircle);

      const title = document.createElement('span');
      title.className = 'option-title';
      title.textContent = opt.title;

      const desc = document.createElement('span');
      desc.className = 'option-desc';
      desc.textContent = opt.desc;

      label.appendChild(input);
      label.appendChild(topRow);
      label.appendChild(title);
      label.appendChild(desc);
      grid.appendChild(label);
    });

    fieldset.appendChild(grid);
    els.questionStage.innerHTML = '';
    els.questionStage.appendChild(fieldset);

    els.prevQuestionBtn.hidden = state.currentStepIndex === 0;
    els.nextQuestionBtn.textContent =
      state.currentStepIndex === total - 1 ? 'Ergebnis anzeigen →' : 'Nächste Frage →';
  }

  /* ==========================================================================
     8. Schritt 4: Halachische Auswertung & Edukatives Dashboard
     ========================================================================== */
  function evaluateKaschrut(answers) {
    const trefeReasons = [];
    const checkReasons = [];
    const rules = [];

    const categoryLabels = {
      meat: 'Fleischig (Basari)',
      dairy: 'Milchig (Chalawi)',
      fish: 'Fisch',
      parve: 'Neutral (Parve)'
    };

    // 1. Trennung Milch & Fleisch
    if (answers.separation === 'mixed') {
      trefeReasons.push(
        'Vermischung von Milch und Fleisch (Basar beChalaw): Das gemeinsame Kochen, Braten oder Verzehren von Fleisch- und Milchprodukten ist nach jüdischem Speisegesetz nicht koscher.'
      );
      rules.push('Strikte Trennung von Fleischigem (Basari) und Milchigem (Chalawi) – auch bei Soßen und Bratfetten.');
    } else if (answers.separation === 'unsure') {
      checkReasons.push(
        'Unklare Trennung von Milch und Fleisch: Versteckte Zutaten wie Butter, Sahne oder Fleischbrühe müssten über die Zutatenliste oder den Koch geklärt werden.'
      );
    } else {
      rules.push('Keine Vermischung von Milch und Fleisch angegeben.');
    }

    // 2. Tierart bei Fleisch oder Fisch
    if (answers.category === 'meat') {
      rules.push('Fleisch (Basari) erfordert koschere Tierarten (Paarhufer & Wiederkäuer oder koscheres Geflügel) sowie koschere Schlachtung (Schechita) und Entblutung.');
      if (answers.species === 'non_kosher') {
        trefeReasons.push(
          'Nicht-koschere Tierart: Schweinefleisch, Hase oder Pferd erfüllen nicht beide Tora-Merkmale (Paarhufer UND Wiederkäuer) und sind daher nicht koscher.'
        );
      } else if (answers.species === 'unsure') {
        checkReasons.push(
          'Unbekannte Fleischart: Ohne eindeutige Herkunft lässt sich weder die Tierart noch die koschere Schlachtung (Schechita) bestätigen.'
        );
      }
    } else if (answers.category === 'fish') {
      rules.push('Fisch gilt als Parve (weder fleischig noch milchig), benötigt aber Flossen UND Schuppen. Traditionell wird Fisch nicht zusammen mit Fleisch gegessen.');
      if (answers.species === 'non_kosher') {
        trefeReasons.push(
          'Fehlende Schuppen und/oder Flossen: Meeresfrüchte (wie Garnelen, Muscheln, Hummer) sowie schuppenlose Fische (z. B. Aal) sind nicht koscher.'
        );
      } else if (answers.species === 'unsure') {
        checkReasons.push(
          'Unklare Fischart: Bei verarbeiteten Fischprodukten muss sichergestellt sein, dass alle Bestandteile von Schuppenfischen stammen.'
        );
      }
    } else if (answers.category === 'dairy') {
      rules.push('Milchprodukte (Chalawi) müssen von koscheren Tieren stammen; besonders bei Käse ist entscheidend, dass kein tierisches Lab aus nicht-koscherer Schlachtung verwendet wurde.');
    } else {
      rules.push('Neutrale Speisen (Parve) können sowohl zu fleischigen als auch zu milchigen Mahlzeiten gegessen werden – vorausgesetzt, sie wurden mit neutralem/passendem Geschirr zubereitet.');
    }

    // 3. Hechscher & Siegel
    if (answers.hechscher === 'no') {
      checkReasons.push(
        'Fehlender Hechscher (Koscher-Siegel): Auch ohne offensichtliche Verbote könnten versteckte Zusatzstoffe (z. B. Emulgatoren, Gelatine, tierisches Lab), nicht-koscheres Kochgeschirr oder – bei Fleisch – fehlende Schechita gegen eine koschere Einstufung sprechen.'
      );
      if (answers.category === 'meat' || answers.category === 'dairy') {
        checkReasons.push(
          'Trennungsfristen & Geschirr beachten: Nach fleischigen Speisen gilt eine traditionelle Wartezeit (je nach Brauch 1–6 Stunden) vor dem Verzehr von Milchprodukten.'
        );
      }
    } else if (answers.hechscher === 'unsure') {
      checkReasons.push(
        'Zertifizierung unbekannt: Ohne sichtbares Koscher-Zertifikat (Hechscher) oder verlässliche Küchenauskunft bleibt eine Restunsicherheit bei Verarbeitung und Töpfen.'
      );
    } else {
      rules.push('Anerkannter Hechscher / zertifizierte koschere Küche bestätigt die Prüfung von Zutaten, Zusatzstoffen und Arbeitsgeräten.');
    }

    // Status-Bestimmung
    if (trefeReasons.length > 0) {
      return {
        status: 'trefe',
        icon: '🔴',
        kicker: 'Ergebnis: Nicht koscher (Trefe)',
        title: `Nicht koscher – Kategorie: ${categoryLabels[answers.category]}`,
        lead: 'Auf Basis deiner Angaben verstößt die Speise gegen mindestens eine grundlegende Regel der Kaschrut.',
        reasons: [...trefeReasons, ...checkReasons],
        rules
      };
    }

    if (checkReasons.length > 0) {
      return {
        status: 'check',
        icon: '🟡',
        kicker: 'Ergebnis: Koscher unter Auflagen / Prüfbedarf',
        title: `Prüfbedarf – Kategorie: ${categoryLabels[answers.category]}`,
        lead: 'Es wurde kein direkter Trefe-Ausschluss festgestellt, für eine verlässliche koschere Bewertung fehlen jedoch wichtige Nachweise (z. B. Hechscher, Geschirr oder Trennungsfristen).',
        reasons: checkReasons,
        rules
      };
    }

    const parveSuffix = answers.category === 'parve' || answers.category === 'fish'
      ? 'Koscher (Parve)'
      : `Koscher (${categoryLabels[answers.category]})`;

    return {
      status: 'kosher',
      icon: '🟢',
      kicker: `Ergebnis: ${parveSuffix}`,
      title: `${parveSuffix} – alle geprüften Kriterien erfüllt`,
      lead: 'Nach deinen Angaben sind Tierart, Trennung von Milch und Fleisch sowie die koschere Zertifizierung (Hechscher) erfüllt.',
      reasons: [
        'Alle vier Prüfpunkte der Kaschrut (Kategorie, Trennung, ggf. Tierart und Hechscher) wurden positiv beantwortet. Achte im Alltag weiterhin auf getrenntes Geschirr und die jeweilige Wartezeit zwischen Fleisch und Milch.'
      ],
      rules
    };
  }

  function renderResultDashboard() {
    const verdict = evaluateKaschrut(state.answers);

    els.verdictCard.className = `verdict-card status-${verdict.status}`;
    els.verdictIcon.textContent = verdict.icon;
    els.verdictKicker.textContent = verdict.kicker;
    els.verdictTitle.textContent = verdict.title;
    els.verdictLead.textContent = verdict.lead;

    els.verdictReasons.innerHTML = '';
    verdict.reasons.forEach((reasonText) => {
      const item = document.createElement('div');
      item.className = 'reason-item';
      item.textContent = reasonText;
      els.verdictReasons.appendChild(item);
    });

    els.halachaRulesList.innerHTML = '';
    verdict.rules.forEach((ruleText) => {
      const li = document.createElement('li');
      li.textContent = ruleText;
      els.halachaRulesList.appendChild(li);
    });

    copyPreviewToThumbnail();

    const summaryPairs = [
      {
        term: 'Kategorie',
        val: {
          meat: 'Fleisch (Basari)',
          dairy: 'Milchig (Chalawi)',
          fish: 'Fisch',
          parve: 'Neutral (Parve)'
        }[state.answers.category] || '–'
      },
      {
        term: 'Milch & Fleisch',
        val: {
          separated: 'Strikt getrennt',
          mixed: 'Kombiniert (Gemischt)',
          unsure: 'Unsicher / unbekannt'
        }[state.answers.separation] || '–'
      }
    ];

    if (state.answers.category === 'meat' || state.answers.category === 'fish') {
      summaryPairs.push({
        term: 'Tierart / Merkmale',
        val: {
          kosher_species: state.answers.category === 'meat' ? 'Paarhufer & Wiederkäuer / Geflügel' : 'Flossen & Schuppen',
          non_kosher: 'Nicht-koschere Tierart',
          unsure: 'Unklar / Mischprodukt'
        }[state.answers.species] || '–'
      });
    }

    summaryPairs.push({
      term: 'Hechscher / Küche',
      val: {
        yes: 'Vorhanden / zertifiziert',
        no: 'Kein Siegel vorhanden',
        unsure: 'Unklar / nicht sichtbar'
      }[state.answers.hechscher] || '–'
    });

    els.answersSummaryList.innerHTML = '';
    summaryPairs.forEach((pair) => {
      const row = document.createElement('div');
      row.className = 'answers-dl-row';
      const dt = document.createElement('dt');
      dt.textContent = pair.term;
      const dd = document.createElement('dd');
      dd.textContent = pair.val;
      row.appendChild(dt);
      row.appendChild(dd);
      els.answersSummaryList.appendChild(row);
    });

    els.dialogSection.hidden = true;
    els.resultSection.hidden = false;
    scrollToSection(els.resultSection);
  }

  /* ==========================================================================
     9. Barrierefreies Info-Modal (Schritt 5: Kritische KI-Reflexion)
     ========================================================================== */
  function getFocusableModalElements() {
    return Array.from(
      els.modalDialog.querySelectorAll(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
      )
    ).filter((el) => !el.hasAttribute('disabled') && el.offsetParent !== null);
  }

  function openAiModal(triggerEl) {
    state.lastFocusedElement = triggerEl || document.activeElement;
    els.modal.hidden = false;
    document.body.style.overflow = 'hidden';
    els.closeModalBtn.focus();
  }

  function closeAiModal() {
    els.modal.hidden = true;
    document.body.style.overflow = '';
    if (state.lastFocusedElement && typeof state.lastFocusedElement.focus === 'function') {
      state.lastFocusedElement.focus();
    }
  }

  function handleModalKeydown(event) {
    if (els.modal.hidden) return;

    if (event.key === 'Escape') {
      event.preventDefault();
      closeAiModal();
      return;
    }

    if (event.key === 'Tab') {
      const focusables = getFocusableModalElements();
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  }

  /* ==========================================================================
     10. Event-Listener & Initialisierung
     ========================================================================== */
  function bindEvents() {
    // Datei- und Kamera-Buttons
    els.chooseFileBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      els.fileInputLibrary.value = '';
      els.fileInputLibrary.click();
    });

    els.cameraCaptureBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      els.fileInputCamera.value = '';
      els.fileInputCamera.click();
    });

    els.changeImageBtn.addEventListener('click', () => {
      els.fileInputLibrary.value = '';
      els.fileInputLibrary.click();
    });

    els.fileInputLibrary.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (file) handleUploadedFile(file);
    });

    els.fileInputCamera.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (file) handleUploadedFile(file);
    });

    // Drop-Zone Klick, Tastatur & Drag-and-Drop
    els.dropZone.addEventListener('click', (e) => {
      if (e.target.closest('button')) return;
      els.fileInputLibrary.value = '';
      els.fileInputLibrary.click();
    });

    els.dropZone.addEventListener('keydown', (e) => {
      if (e.target !== els.dropZone) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        els.fileInputLibrary.value = '';
        els.fileInputLibrary.click();
      }
    });

    ['dragenter', 'dragover'].forEach((evtName) => {
      els.dropZone.addEventListener(evtName, (e) => {
        e.preventDefault();
        e.stopPropagation();
        els.dropZone.classList.add('is-dragover');
      });
    });

    ['dragleave', 'drop'].forEach((evtName) => {
      els.dropZone.addEventListener(evtName, (e) => {
        e.preventDefault();
        e.stopPropagation();
        els.dropZone.classList.remove('is-dragover');
      });
    });

    els.dropZone.addEventListener('drop', (e) => {
      const files = e.dataTransfer && e.dataTransfer.files;
      if (files && files[0]) {
        handleUploadedFile(files[0]);
      }
    });

    // Demo-Beispiele
    els.sampleButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.getAttribute('data-sample');
        loadSampleDish(key, btn.textContent.trim());
      });
    });

    // Übergang Schritt 2 -> Schritt 3
    els.startDialogBtn.addEventListener('click', () => {
      state.currentStepIndex = 0;
      renderCurrentQuestion();
      els.dialogSection.hidden = false;
      els.resultSection.hidden = true;
      scrollToSection(els.dialogSection);
    });

    // Dialog-Navigation
    els.prevQuestionBtn.addEventListener('click', () => {
      clearError(els.questionError);
      if (state.currentStepIndex > 0) {
        state.currentStepIndex -= 1;
        renderCurrentQuestion();
      }
    });

    els.nextQuestionBtn.addEventListener('click', () => {
      const questions = getActiveQuestions();
      const currentQ = questions[state.currentStepIndex];

      if (!state.answers[currentQ.id]) {
        showError(els.questionError, 'Bitte wähle eine Antwort aus, um fortzufahren.');
        return;
      }

      clearError(els.questionError);

      if (state.currentStepIndex < questions.length - 1) {
        state.currentStepIndex += 1;
        renderCurrentQuestion();
      } else {
        renderResultDashboard();
      }
    });

    // Ergebnis-Aktionen
    els.editAnswersBtn.addEventListener('click', () => {
      els.resultSection.hidden = true;
      els.dialogSection.hidden = false;
      renderCurrentQuestion();
      scrollToSection(els.dialogSection);
    });

    els.restartBtn.addEventListener('click', () => {
      resetWorkflowAnswers();
      state.imageLoaded = false;
      state.imageName = '';
      state.visionResult = null;
      els.previewWrapper.hidden = true;
      els.analysisSection.hidden = true;
      els.dialogSection.hidden = true;
      els.resultSection.hidden = true;
      clearError(els.uploadError);
      const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollTo({ top: 0, behavior: prefersReduced ? 'auto' : 'smooth' });
    });

    // Modal-Steuerung
    els.openAiModalBtn.addEventListener('click', () => openAiModal(els.openAiModalBtn));
    els.openAiModalResultBtn.addEventListener('click', () => openAiModal(els.openAiModalResultBtn));
    els.inlineModalTriggers.forEach((btn) => {
      btn.addEventListener('click', () => openAiModal(btn));
    });
    els.closeModalBtn.addEventListener('click', closeAiModal);
    els.modalConfirmBtn.addEventListener('click', closeAiModal);

    els.modal.addEventListener('click', (e) => {
      if (e.target === els.modal) {
        closeAiModal();
      }
    });

    document.addEventListener('keydown', handleModalKeydown);
  }

  bindEvents();
})();
