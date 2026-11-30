// Puts the day's words on the page and wires up the day buttons and the recordings.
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

    stopPlaying();
    listEl.replaceChildren(...entries.map(buildEntry));
  }

  function buildEntry(entry) {
    const item = entryTemplate.content.firstElementChild.cloneNode(true);
    item.style.setProperty('--chars', entry.word.length);
    item.querySelector('.headword-text').textContent = entry.word;

    const speakButton = item.querySelector('.speak');
    speakButton.setAttribute('aria-label', `Hear ${entry.word}`);
    speakButton.dataset.audio = WordAudio.fileFor(entry.word);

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

  // ---------- Playing a word's recording ----------

  const player = new Audio();
  let playingButton = null;
  let playCount = 0;

  function play(button) {
    stopPlaying();
    const thisPlay = ++playCount;
    playingButton = button;
    button.classList.add('is-speaking');
    player.src = button.dataset.audio;
    player.play().catch(() => {
      // The recording could not be played. Ignore the notice if a newer tap has already taken over.
      if (thisPlay === playCount) stopPlaying();
    });
  }

  function stopPlaying() {
    player.pause();
    if (playingButton) playingButton.classList.remove('is-speaking');
    playingButton = null;
  }

  player.addEventListener('ended', stopPlaying);
  listEl.addEventListener('click', (event) => {
    const button = event.target.closest('.speak');
    if (button) play(button);
  });

  render();
})();
