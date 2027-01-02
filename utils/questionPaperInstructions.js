const cheerio = require('cheerio');

const QUESTION_COUNT_PLACEHOLDER = '{{questionCount}}';

const getDefaultQuestionPaperInstructionItems = () => ({
  en: {
    heading: 'INSTRUCTIONS',
    items: [
      { label: '1', text: 'Immediately after the commencement of the examination, check that this test booklet does not have any unprinted, torn or missing page or item. If so, get it replaced by a complete test booklet.' },
      { label: '2', text: 'It is the candidate’s responsibility to fill and encode the Roll Number and Test Booklet Series A, B, C or D at the appropriate places on the OMR Answer Sheet. Any omission or discrepancy will render the Answer Sheet liable for rejection.' },
      { label: '3', text: 'Enter your Roll Number in the box provided on this test booklet. Do not write anything else on the test booklet.' },
      { label: '4', text: `This test booklet contains ${QUESTION_COUNT_PLACEHOLDER} items (questions). Each item has four responses (answers). Choose the response you consider the best. Choose only one response for each item.` },
      { label: '5', text: 'Mark all your responses only on the separate Answer Sheet provided. Read the directions on the Answer Sheet.' },
      { label: '6', text: 'All items carry equal marks.' },
      { label: '7', text: 'Before you mark your responses, fill in the particulars on the Answer Sheet as given in the instructions sent with your Admission Certificate.' },
      { label: '8', text: 'After the examination, hand over only the Answer Sheet to the Invigilator. You may take the test booklet with you.' },
      { label: '9', text: 'Sheets for rough work are appended at the end of the test booklet.' },
      { label: '10', text: 'Penalty for wrong answers: there will be a penalty for wrong answers marked by a candidate.' },
      { label: '(i)', text: 'Each question has four alternatives. For each wrong answer, one-third of the marks assigned to that question will be deducted as penalty.' },
      { label: '(ii)', text: 'If more than one answer is given, it will be treated as a wrong answer even if one of the given answers is correct, and the same penalty will apply.' },
      { label: '(iii)', text: 'If a question is left blank, there will be no penalty for that question.' }
    ]
  },
  hi: {
    heading: 'अनुदेश',
    items: [
      { label: '1', text: 'परीक्षा प्रारम्भ होने के तुरन्त बाद, आप इस परीक्षा पुस्तिका की पड़ताल अवश्य कर लें कि इसमें कोई बिना छपा, फटा या छूटा हुआ पृष्ठ अथवा प्रश्नांश आदि न हो। यदि ऐसा है, तो इसे सही परीक्षा पुस्तिका से बदल लें।' },
      { label: '2', text: 'OMR उत्तर-पत्रक में उचित स्थान पर रोल नम्बर और परीक्षा पुस्तिका अनुक्रम A, B, C या D को ध्यान से भरना केवल उम्मीदवार की जिम्मेदारी है। किसी भी चूक या विसंगति पर उत्तर-पत्रक निरस्त कर दिया जाएगा।' },
      { label: '3', text: 'इस परीक्षा पुस्तिका पर दिए गए कोष्ठक में अपना अनुक्रमांक लिखें। परीक्षा पुस्तिका पर और कुछ न लिखें।' },
      { label: '4', text: `इस परीक्षा पुस्तिका में ${QUESTION_COUNT_PLACEHOLDER} प्रश्नांश (प्रश्न) दिए गए हैं। प्रत्येक प्रश्नांश में चार प्रत्युत्तर (उत्तर) दिए गए हैं। इनमें से एक प्रत्युत्तर चुनें। यदि एक से अधिक प्रत्युत्तर सही लगें, तो वही अंकित करें जो सर्वाधिक सही लगे। प्रत्येक प्रश्नांश के लिए केवल एक ही प्रत्युत्तर चुनना है।` },
      { label: '5', text: 'अपने सभी प्रत्युत्तर अलग से दिए गए उत्तर-पत्रक पर ही अंकित करें। उत्तर-पत्रक में दिए गए निर्देश देखें।' },
      { label: '6', text: 'सभी प्रश्नांशों के अंक समान हैं।' },
      { label: '7', text: 'प्रत्युत्तर अंकित करने से पहले, प्रवेश प्रमाण-पत्र के साथ प्रेषित अनुदेशों के अनुसार उत्तर-पत्रक में आवश्यक विवरण भरें।' },
      { label: '8', text: 'उत्तर-पत्रक भरने के बाद तथा परीक्षा के समापन पर केवल उत्तर-पत्रक अधीक्षक को सौंप दें। परीक्षा पुस्तिका अपने साथ ले जा सकते हैं।' },
      { label: '9', text: 'कच्चे काम के लिए पत्रक परीक्षा पुस्तिका के अंत में संलग्न हैं।' },
      { label: '10', text: 'गलत उत्तरों के लिए दंड : उम्मीदवार द्वारा दिए गए गलत उत्तरों के लिए दंड दिया जाएगा।' },
      { label: '(i)', text: 'प्रत्येक प्रश्नांश के चार उत्तर हैं। प्रत्येक गलत उत्तर के लिए उस प्रश्न के अंकों का एक-तिहाई दंड के रूप में काटा जाएगा।' },
      { label: '(ii)', text: 'एक से अधिक उत्तर देने पर उत्तर गलत माना जाएगा, भले ही उनमें एक उत्तर सही हो, और उसी तरह का दंड दिया जाएगा।' },
      { label: '(iii)', text: 'यदि प्रश्न का उत्तर नहीं दिया जाता है, तो उस प्रश्न के लिए कोई दंड नहीं दिया जाएगा।' }
    ],
    note: 'Note : English version of the instructions is printed on the back cover of this Booklet.'
  }
});

const escapeHtml = (text) => String(text)
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;');

const formatLabel = (label) => label.startsWith('(') ? label : `${label}.`;

const legacyInstructionsToHtml = (content) => {
  const paragraphs = content.items.map(({ label, text }) =>
    `<p><strong>${escapeHtml(formatLabel(label))}</strong> ${escapeHtml(text)}</p>`
  );
  if (content.note) paragraphs.push(`<p>${escapeHtml(content.note)}</p>`);
  return paragraphs.join('');
};

const getDefaultQuestionPaperInstructionConfig = () => {
  const defaults = getDefaultQuestionPaperInstructionItems();
  return {
    en: { heading: defaults.en.heading, html: legacyInstructionsToHtml(defaults.en) },
    hi: { heading: defaults.hi.heading, html: legacyInstructionsToHtml(defaults.hi) }
  };
};

const fontSizeToPoints = (value, parentSize) => {
  const match = /^(\d+(?:\.\d+)?)(px|pt|em|rem|%)?$/i.exec(String(value).trim());
  if (!match) return null;

  const amount = Number(match[1]);
  const unit = (match[2] || 'px').toLowerCase();
  const points = unit === 'pt' ? amount
    : unit === 'em' || unit === 'rem' ? amount * parentSize
      : unit === '%' ? amount * parentSize / 100
        : amount * 0.75;

  if (!Number.isFinite(points)) return null;
  return Math.min(36, Math.max(6, points));
};

const instructionFontSizeFromElement = (element) => {
  const ancestors = [];
  for (let node = element; node && node.type !== 'root'; node = node.parent) ancestors.unshift(node);

  let inheritedSize = 12;
  let hasExplicitSize = false;
  const readFontSize = (node, parentSize) => {
    const match = /(?:^|;)\s*font-size\s*:\s*([^;]+)/i.exec(String(node.attribs?.style || ''));
    return match ? fontSizeToPoints(match[1], parentSize) : null;
  };

  for (const ancestor of ancestors) {
    const size = readFontSize(ancestor, inheritedSize);
    if (size !== null) {
      inheritedSize = size;
      hasExplicitSize = true;
    }
  }

  let largestSize = hasExplicitSize ? inheritedSize : null;
  const visit = (node, parentSize, inheritedExplicitSize) => {
    const parsedSize = readFontSize(node, parentSize);
    const size = parsedSize === null ? parentSize : parsedSize;
    const hasExplicitSize = inheritedExplicitSize || parsedSize !== null;

    if (node.type === 'text') {
      if (hasExplicitSize && node.data.trim()) largestSize = Math.max(largestSize || 0, size);
      return;
    }

    for (const child of node.children || []) visit(child, size, hasExplicitSize);
  };

  for (const child of element.children || []) visit(child, inheritedSize, hasExplicitSize);
  return largestSize;
};

const instructionItemsFromHtml = (html, includeFontSize = false) => {
  const $ = cheerio.load(html);
  const items = [];
  const addItem = (label, text, element) => {
    const normalizedText = text.replace(/\s+/g, ' ').trim();
    if (!normalizedText) return;
    items.push(includeFontSize
      ? { label, text: normalizedText, fontSize: instructionFontSizeFromElement(element) }
      : { label, text: normalizedText });
  };

  const visit = (parent) => {
    $(parent).children().each((_, element) => {
      const tag = String(element.name || '').toLowerCase();
      if (tag === 'ol' || tag === 'ul') {
        const start = Number($(element).attr('start')) || 1;
        $(element).children('li').each((index, listItem) => {
          addItem(tag === 'ol' ? String(start + index) : '•', $(listItem).text(), listItem);
        });
      } else if (tag === 'p') {
        const firstChild = $(element).children().first();
        if (firstChild.length && ['strong', 'b'].includes(String(firstChild.get(0).name).toLowerCase())) {
          const label = firstChild.text().trim().replace(/\.$/, '');
          const body = $(element).clone();
          body.children().first().remove();
          addItem(label, body.text(), element);
        } else {
          addItem('', $(element).text(), element);
        }
      } else if (/^h[1-6]$/.test(tag)) {
        addItem('', $(element).text(), element);
      } else if (['div', 'blockquote', 'section'].includes(tag)) {
        visit(element);
      } else {
        addItem('', $(element).text(), element);
      }
    });
  };

  visit($('body'));
  return items;
};

const getQuestionPaperInstructionPdfItems = (html) => instructionItemsFromHtml(html, true);

const validateQuestionPaperInstructionConfig = (configuration) => {
  if (!configuration || typeof configuration !== 'object' || Array.isArray(configuration)) {
    return 'Question-paper instructions must contain English and Hindi versions.';
  }

  for (const language of ['en', 'hi']) {
    const content = configuration[language];
    if (!content || typeof content !== 'object' || Array.isArray(content) ||
      typeof content.heading !== 'string' || !content.heading.trim()) {
      return `The ${language === 'en' ? 'English' : 'Hindi'} instructions are incomplete.`;
    }

    if (typeof content.html === 'string') {
      if (!content.html.trim() || !cheerio.load(content.html).text().trim()) {
        return `The ${language === 'en' ? 'English' : 'Hindi'} instructions cannot be empty.`;
      }
      continue;
    }

    if (!Array.isArray(content.items) || content.items.length === 0 ||
      (content.note !== undefined && typeof content.note !== 'string')) {
      return `The ${language === 'en' ? 'English' : 'Hindi'} instructions are incomplete.`;
    }
    for (const item of content.items) {
      if (!item || typeof item !== 'object' || Array.isArray(item) ||
        typeof item.label !== 'string' || !item.label.trim() ||
        typeof item.text !== 'string' || !item.text.trim()) {
        return `Every ${language === 'en' ? 'English' : 'Hindi'} instruction needs a label and text.`;
      }
    }
  }

  if (Array.isArray(configuration.en.items) && Array.isArray(configuration.hi.items) &&
    configuration.en.items.length !== configuration.hi.items.length) {
    return 'English and Hindi instructions must have the same number of items.';
  }

  return null;
};

const normalizeQuestionPaperInstructionConfig = (configuration) => {
  const validationError = validateQuestionPaperInstructionConfig(configuration);
  if (validationError) throw new TypeError(validationError);

  const normalizeLanguage = (content) => ({
    heading: content.heading.trim(),
    html: typeof content.html === 'string' ? content.html : legacyInstructionsToHtml(content)
  });

  return {
    en: normalizeLanguage(configuration.en),
    hi: normalizeLanguage(configuration.hi)
  };
};

const getQuestionPaperInstructions = (questionCount, configuration) => {
  const count = Number(questionCount) || 0;
  const template = normalizeQuestionPaperInstructionConfig(
    configuration || getDefaultQuestionPaperInstructionConfig()
  );

  const renderLanguage = (content) => {
    const html = content.html.split(QUESTION_COUNT_PLACEHOLDER).join(String(count));
    return {
      heading: content.heading,
      html,
      items: instructionItemsFromHtml(html)
    };
  };

  return {
    en: renderLanguage(template.en),
    hi: renderLanguage(template.hi)
  };
};

module.exports = {
  QUESTION_COUNT_PLACEHOLDER,
  getDefaultQuestionPaperInstructionConfig,
  getQuestionPaperInstructions,
  getQuestionPaperInstructionPdfItems,
  normalizeQuestionPaperInstructionConfig,
  validateQuestionPaperInstructionConfig
};
