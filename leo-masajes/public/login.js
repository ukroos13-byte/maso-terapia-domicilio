// login.js — Lógica del sitio de agendamiento
// Leonardo Urrutia — Terapeuta Manual

const API_BASE = window.location.origin;
const WHATSAPP_NUMBER = '573233496500';

let availabilityCache = [];

// ---------- Cargar y pintar disponibilidad ----------
async function loadAvailability() {
  const board = document.getElementById('calendarBoard');
  try {
    const res = await fetch(`${API_BASE}/api/availability?days=14`);
    if (!res.ok) throw new Error('Respuesta no válida del servidor');
    availabilityCache = await res.json();
    renderCalendarBoard(availabilityCache);
    updateTimeOptionsForSelectedDate();
  } catch (err) {
    board.innerHTML = `<p class="error-msg">No se pudo cargar la disponibilidad. Verifica que el servidor esté activo.</p>`;
    console.error(err);
  }
}

function renderCalendarBoard(days) {
  const board = document.getElementById('calendarBoard');
  board.innerHTML = '';

  days.forEach(day => {
    const ticket = document.createElement('div');
    ticket.className = 'day-ticket';

    const weekdayCap = day.weekday.charAt(0).toUpperCase() + day.weekday.slice(1);

    if (day.slots.length === 0) {
      ticket.innerHTML = `
        <div class="day-name">${weekdayCap}</div>
        <div class="day-date">${day.dayLabel}</div>
        <p class="no-slots">Sin atención</p>
      `;
    } else {
      const chips = day.slots.map(s =>
        `<li class="slot-chip${s.occupied ? ' occupied' : ''}">${s.time}</li>`
      ).join('');

      ticket.innerHTML = `
        <div class="day-name">${weekdayCap}</div>
        <div class="day-date">${day.dayLabel}</div>
        <ul class="slot-list">${chips}</ul>
      `;
    }
    board.appendChild(ticket);
  });
}

// ---------- Fecha / hora del formulario ----------
function setupDateInput() {
  const dateInput = document.getElementById('date');
  const today = new Date();
  const max = new Date();
  max.setDate(today.getDate() + 13);

  dateInput.min = today.toISOString().split('T')[0];
  dateInput.max = max.toISOString().split('T')[0];

  dateInput.addEventListener('change', updateTimeOptionsForSelectedDate);
}

function updateTimeOptionsForSelectedDate() {
  const dateInput = document.getElementById('date');
  const timeSelect = document.getElementById('time');
  const selectedDate = dateInput.value;

  if (!selectedDate) {
    timeSelect.disabled = true;
    timeSelect.innerHTML = '<option value="">Selecciona primero una fecha</option>';
    return;
  }

  const dayData = availabilityCache.find(d => d.date === selectedDate);

  if (!dayData || dayData.slots.length === 0) {
    timeSelect.disabled = true;
    timeSelect.innerHTML = '<option value="">No hay atención ese día</option>';
    return;
  }

  const available = dayData.slots.filter(s => !s.occupied);

  if (available.length === 0) {
    timeSelect.disabled = true;
    timeSelect.innerHTML = '<option value="">Sin horarios disponibles ese día</option>';
    return;
  }

  timeSelect.disabled = false;
  timeSelect.innerHTML = '<option value="" disabled selected>Selecciona una hora</option>' +
    available.map(s => `<option value="${s.time}">${s.time}</option>`).join('');
}

// ---------- Envío del formulario ----------
function buildWhatsappMessage(data) {
  const lines = [
    'Hola, quiero agendar una cita:',
    `Nombre: ${data.name}`,
    `Teléfono: ${data.phone}`,
    `Servicio: ${data.service}`,
    `Fecha: ${data.date}`,
    `Hora: ${data.time}`,
    `Dirección: ${data.address}`,
    data.notes ? `Notas: ${data.notes}` : null,
    'Para agendar tu cita paga el 50% del valor.'
  ].filter(Boolean);
  return lines.join('\n');
}

function setupForm() {
  const form = document.getElementById('bookingForm');
  const statusEl = document.getElementById('formStatus');
  const submitBtn = document.getElementById('submitBtn');

  form.addEventListener('submit', async (e) => {
    e.preventDefault();

    const data = {
      name: document.getElementById('name').value.trim(),
      phone: document.getElementById('phone').value.trim(),
      service: document.getElementById('service').value,
      date: document.getElementById('date').value,
      time: document.getElementById('time').value,
      address: document.getElementById('address').value.trim(),
      notes: document.getElementById('notes').value.trim()
    };

    if (!data.name || !data.phone || !data.service || !data.date || !data.time || !data.address) {
      statusEl.textContent = 'Por favor completa todos los campos obligatorios.';
      statusEl.className = 'form-status err';
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = 'Enviando…';
    statusEl.textContent = '';
    statusEl.className = 'form-status';

    try {
      const res = await fetch(`${API_BASE}/api/book`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      });
      const result = await res.json();

      if (!res.ok || !result.success) {
        throw new Error(result.error || 'No se pudo registrar la cita.');
      }

      statusEl.textContent = '¡Cita registrada! Se abrirá WhatsApp para confirmar con Leonardo.';
      statusEl.className = 'form-status ok';

      // Abrir WhatsApp con el mensaje pre-armado hacia +57 323 349 6500
      const message = encodeURIComponent(buildWhatsappMessage(data));
      window.open(`https://wa.me/${WHATSAPP_NUMBER}?text=${message}`, '_blank');

      form.reset();
      // El formulario y el calendario se refrescan automáticamente al confirmarse la cita
      await loadAvailability();

    } catch (err) {
      statusEl.textContent = err.message || 'Ocurrió un error. Intenta nuevamente.';
      statusEl.className = 'form-status err';
      // Si el horario ya fue tomado por otra persona, refrescamos la disponibilidad
      await loadAvailability();
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Confirmar y enviar por WhatsApp';
    }
  });
}

// ---------- Init ----------
document.addEventListener('DOMContentLoaded', () => {
  setupDateInput();
  setupForm();
  loadAvailability();

  // Refresca la disponibilidad periódicamente para reflejar reservas de otros clientes
  setInterval(loadAvailability, 60000);
});