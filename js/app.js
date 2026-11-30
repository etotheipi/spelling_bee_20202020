// Puts the day's words on the page and wires up the day buttons and the voice.
(function () {
  'use strict';

  const schedule = Schedule.createSchedule({
    words: WORDS,
    groupCount: CONFIG.groupCount,
    perGroup: CONFIG.wordsPerGroup,
    seed: CONFIG.seed,
  });

  const dayNumberEl = document.getElementById('day-number');
  const dayDateEl = document.getElementById('day-date');
  const prevButton = document.getElementById('prev-day');
  const todayButton = document.getElementById('go-today');
  const nextButton = document.getElementById('next-day');
  const howEl = document.getElementById('how');
  const statusEl = document.getElementById('status');
  const listEl = document.getElementById('words');
  const entryTemplate = document.getElementById('entry-template');

  const dateFormat = new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'short', day: 'numeric' });

  // ---------- Which day ----------

  // Day index 0 is Day 1. Before the start date the real index is negative, and the page opens on Day 1.
  let realToday = Schedule.dayIndexForDate(CONFIG.startDate, new Date());
  let shownIndex = Math.max(0, realToday);

  function show(dayIndex) {
    shownIndex = Math.max(0, dayIndex);
    render();
  }

  prevButton.addEventListener('click', () => show(shownIndex - 1));
  nextButton.addEventListener('click', () => show(shownIndex + 1));
  todayButton.addEventListener('click', () => show(realToday));

  // If the page is left open overnight, move on to the new day when she comes
  // back to it (unless she had deliberately flipped to a different day).
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    const now = Schedule.dayIndexForDate(CONFIG.startDate, new Date());
    if (now === realToday) return;
    const wasOnToday = shownIndex === Math.max(0, realToday);
    realToday = now;
    show(wasOnToday ? realToday : shownIndex);
  });

  // ---------- Drawing the page ----------

  function render() {
    const dayNumber = shownIndex + 1;
    const dateText = dateFormat.format(Schedule.dateForDayIndex(CONFIG.startDate, shownIndex));
    const entries = schedule.wordsForDay(shownIndex);

    dayNumberEl.textContent =
      dayNumber <= CONFIG.programDays ? `${dayNumber} of ${CONFIG.programDays}` : String(dayNumber);
    dayDateEl.textContent = shownIndex === realToday ? `Today, ${dateText}` : dateText;
    prevButton.disabled = shownIndex === 0;
    todayButton.disabled = shownIndex === Math.max(0, realToday);
    document.title = `Day ${dayNumber}: ${entries.length} spelling words`;
    statusEl.textContent = `Showing day ${dayNumber}, ${dateText}.`;

    stopSpeaking();
    listEl.replaceChildren(...entries.map(buildEntry));
  }

  function buildEntry(entry) {
    const item = entryTemplate.content.firstElementChild.cloneNode(true);
    item.style.setProperty('--chars', entry.word.length);
    item.querySelector('.headword-text').textContent = entry.word;

    const speakButton = item.querySelector('.speak');
    speakButton.setAttribute('aria-label', `Hear ${entry.word}`);
    speakButton.dataset.say = entry.say || entry.word;

    item.querySelector('.definition').textContent = entry.def;
    fillSentence(item.querySelector('.sentence'), entry);

    if (entry.alt) {
      const altEl = item.querySelector('.alt');
      const spelling = document.createElement('strong');
      spelling.textContent = entry.alt.spelling;
      altEl.append('Also spelled ', spelling, ` (${entry.alt.note})`);
      altEl.hidden = false;
    }
    return item;
  }

  // The sentence, with the word itself marked so it can be highlighted.
  function fillSentence(sentenceEl, entry) {
    const at = entry.sentence.toLowerCase().indexOf(entry.word.toLowerCase());
    if (at === -1) {
      sentenceEl.textContent = entry.sentence;
      return;
    }
    const mark = document.createElement('mark');
    mark.textContent = entry.sentence.slice(at, at + entry.word.length);
    sentenceEl.append(entry.sentence.slice(0, at), mark, entry.sentence.slice(at + entry.word.length));
  }

  // ---------- Saying a word out loud ----------

  const synth = 'speechSynthesis' in window ? window.speechSynthesis : null;
  let voice = null;

  // Use a clear American English voice when the device has one.
  function chooseVoice() {
    const english = synth.getVoices().filter((v) => /^en\b/i.test(v.lang));
    const american = english.filter((v) => /^en[-_]US/i.test(v.lang));
    const pool = american.length ? american : english;
    voice =
      pool.find((v) => /Google US English|Samantha|Ava|Aria|Jenny/.test(v.name)) ||
      pool.find((v) => v.default) ||
      pool[0] ||
      null;
  }

  function speak(text, button) {
    if (!voice) chooseVoice();
    stopSpeaking();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = voice ? voice.lang : 'en-US';
    if (voice) utterance.voice = voice;
    utterance.rate = 0.85; // a little slower than normal, so every syllable is clear
    utterance.onstart = () => button.classList.add('is-speaking');
    utterance.onend = utterance.onerror = () => button.classList.remove('is-speaking');
    synth.speak(utterance);
  }

  function stopSpeaking() {
    if (synth) synth.cancel();
  }

  if (synth) {
    chooseVoice();
    if (typeof synth.addEventListener === 'function') synth.addEventListener('voiceschanged', chooseVoice);
    listEl.addEventListener('click', (event) => {
      const button = event.target.closest('.speak');
      if (button) speak(button.dataset.say, button);
    });
    window.addEventListener('pagehide', stopSpeaking);
  } else {
    document.body.classList.add('no-speech');
    howEl.textContent =
      'Write each word 20 times. This browser cannot read words aloud. Open the page in Chrome, Safari or Edge to hear them.';
  }

  render();
})();
