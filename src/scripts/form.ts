// The contact form opens the visitor's email app with the enquiry written out.
// shortcut: no server endpoint, upgrade to a form service (Formspree, Resend) when leads need tracking.

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

interface Field { el: HTMLInputElement | HTMLTextAreaElement; err: HTMLElement; test: (v: string) => boolean; msg: string }

export function isValidEmail(value: string): boolean {
  return EMAIL_RE.test(value.trim());
}

function showError(f: Field, ok: boolean) {
  f.err.textContent = ok ? '' : f.msg;
  if (ok) { f.el.removeAttribute('aria-invalid'); return; }
  f.el.setAttribute('aria-invalid', 'true');
  f.el.setAttribute('aria-describedby', f.err.id);
}

export function buildMailto(form: HTMLFormElement): string {
  const data = new FormData(form);
  const needs = data.getAll('needs');
  const lines = ['Name: ' + data.get('name'), 'Email: ' + data.get('email')];
  if (needs.length) lines.push('Needs: ' + needs.join(', '));
  lines.push('', String(data.get('message')));
  const subject = form.dataset.subject + ' ' + data.get('name');
  return `mailto:${form.dataset.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(lines.join('\n'))}`;
}

export function initForm(form: HTMLFormElement) {
  const d = form.dataset;
  const field = (id: string, test: Field['test'], msg = ''): Field => ({
    el: form.querySelector<HTMLInputElement>('#' + id)!, err: form.querySelector<HTMLElement>(`#${id}-err`)!, test, msg,
  });
  const fields = [
    field('f-name', (v) => v.trim().length > 1, d.errName),
    field('f-email', isValidEmail, d.errEmail),
    field('f-msg', (v) => v.trim().length > 9, d.errMsg),
  ];
  const status = form.querySelector<HTMLElement>('#form-status')!;

  fields.forEach((f) => f.el.addEventListener('input', () => { if (f.test(f.el.value)) showError(f, true); }));
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const invalid = fields.filter((f) => { const ok = f.test(f.el.value); showError(f, ok); return !ok; });
    if (invalid.length) { invalid[0].el.focus(); status.textContent = ''; delete status.dataset.ok; return; }
    window.location.href = buildMailto(form);
    status.textContent = d.ok ?? '';
    status.dataset.ok = '';
  });
}
