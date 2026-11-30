// Where the recording of a word lives. Shared by the page, the tests and the
// script that makes the recordings (tools/make_audio.py), so they always agree.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WordAudio = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // "Addis Ababa" -> "audio/addis-ababa.mp3", "piñata" -> "audio/pinata.mp3"
  function fileFor(word) {
    const name = word
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '') // drop accents
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    return `audio/${name}.mp3`;
  }

  return { fileFor };
});
