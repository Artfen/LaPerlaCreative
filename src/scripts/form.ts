// The contact form posts the enquiry to FormSubmit, which forwards it to the studio's inbox:
// mailto alone does nothing for visitors without a desktop email app.
// shortcut: FormSubmit only forwards emails, upgrade to Formspree or Resend when leads need tracking.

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

/** The fields FormSubmit receives: `email` becomes the reply-to, `_honey` traps bots. */
export function buildPayload(data: FormData, subject: string): Record<string, string> {
  const name = String(data.get('name') ?? '').trim();
  return {
    name,
    email: String(data.get('email') ?? '').trim(),
    needs: data.getAll('needs').join(', ') || '-',
    message: String(data.get('message') ?? '').trim(),
    _subject: `${subject} ${name}`,
    _template: 'table',
    _honey: String(data.get('_honey') ?? ''),
  };
}

async function send(form: HTMLFormElement): Promise<boolean> {
  const res = await fetch(`https://formsubmit.co/ajax/${form.dataset.email}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(buildPayload(new FormData(form), form.dataset.subject ?? '')),
  }).catch(() => null);
  if (!res?.ok) return false;
  const json = await res.json().catch(() => ({}));
  return String(json.success) === 'true';
}

function setStatus(status: HTMLElement, text: string, ok: boolean) {
  status.textContent = text;
  if (ok) status.dataset.ok = '';
  else delete status.dataset.ok;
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
  const button = form.querySelector<HTMLButtonElement>('button[type="submit"]')!;

  fields.forEach((f) => f.el.addEventListener('input', () => { if (f.test(f.el.value)) showError(f, true); }));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const invalid = fields.filter((f) => { const ok = f.test(f.el.value); showError(f, ok); return !ok; });
    if (invalid.length) { invalid[0].el.focus(); setStatus(status, '', false); return; }
    button.disabled = true;
    setStatus(status, d.sending ?? '', false);
    const sent = await send(form);
    button.disabled = false;
    setStatus(status, (sent ? d.ok : d.error) ?? '', sent);
    if (sent) form.reset();
  });
}

/** Copies the address on click too: the mailto link does nothing without a desktop email app. */
export function initEmailCopy(link: HTMLAnchorElement, status: HTMLElement) {
  link.addEventListener('click', () => {
    navigator.clipboard?.writeText(link.textContent!.trim())
      .then(() => { status.textContent = status.dataset.copied ?? ''; })
      .catch(() => {});
  });
}
