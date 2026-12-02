// Chip toggle (services filter chips)
document.querySelectorAll('.chip[data-toggle]').forEach(chip => {
  chip.addEventListener('click', () => chip.classList.toggle('is-active'));
});

// Booking flow: simple step switcher
const steps = document.querySelectorAll('.bstep');
const panels = document.querySelectorAll('[data-panel]');
function goToStep(n){
  steps.forEach((s, i) => {
    s.classList.remove('is-active','is-done');
    if(i < n) s.classList.add('is-done');
    if(i === n) s.classList.add('is-active');
  });
  panels.forEach(p => p.style.display = (Number(p.dataset.panel) === n) ? 'block' : 'none');
  window.scrollTo({top:0, behavior:'smooth'});
}
document.querySelectorAll('[data-next]').forEach(btn => {
  btn.addEventListener('click', () => goToStep(Number(btn.dataset.next)));
});
document.querySelectorAll('[data-back]').forEach(btn => {
  btn.addEventListener('click', () => goToStep(Number(btn.dataset.back)));
});
if(panels.length) goToStep(0);

// Time slot picker
document.querySelectorAll('.slot:not(.is-off)').forEach(slot => {
  slot.addEventListener('click', () => {
    slot.parentElement.querySelectorAll('.slot').forEach(s => s.classList.remove('is-active'));
    slot.classList.add('is-active');
  });
});

// Admin: assign vendor modal
const modalBackdrop = document.getElementById('assignModal');
document.querySelectorAll('[data-open-assign]').forEach(btn => {
  btn.addEventListener('click', () => {
    const bookingLabel = btn.dataset.openAssign;
    const label = document.getElementById('assignBookingLabel');
    if(label) label.textContent = bookingLabel;
    modalBackdrop?.classList.add('is-open');
  });
});
document.querySelectorAll('[data-close-modal]').forEach(el => {
  el.addEventListener('click', () => modalBackdrop?.classList.remove('is-open'));
});
document.querySelectorAll('.vendor-pick').forEach(el => {
  el.addEventListener('click', () => {
    modalBackdrop?.classList.remove('is-open');
  });
});
