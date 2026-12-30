const accountStore = {
  getItem(key) { return localStorage.getItem('practice.' + key); },
  setItem(key, value) { localStorage.setItem('practice.' + key, value); },
  saveMessage: 'Saved on this iPad.'
};
const statusLabel = document.createElement('span');
statusLabel.textContent = 'On-device practice';
document.getElementById('logout').replaceWith(statusLabel);
