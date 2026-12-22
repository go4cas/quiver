import { html, nextTick, onCleanup, reactive } from '@arrow-js/core'
import { useMeta } from '@go4cas/quiver'

export const meta = { title: 'AI' }

// Basecoat's chat blocks (message, bubble, trace, item, input group) on Arrow state.
// Markup adapted from Basecoat's AI guides (MIT). Replies are scripted: nothing is sent.

/** @typedef {{ id: number, question: string, step: string, answer: string, status: 'thinking' | 'streaming' | 'done', approval: '' | 'pending' | 'approved' | 'denied' }} Turn */

/** @type {Record<string, [step: string, answer: string]>} */
const REPLIES = {
  'What is at risk today?': ['Checked 14 deliveries', 'Two need attention. DL-2047 is overdue, and DL-2052 is at risk at 55%.'],
  'Draft an apology': ['Read the DL-2043 history', 'Hello, we missed you at 10:03 today. Sorry for the trouble. Reply with a time that suits you and we will come back.'],
}
const FALLBACK = ['Looked for a scripted reply', 'This is a demo, so I only know the suggested questions.']

const icon = {
  done: () => html`<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/></svg>`,
  denied: () => html`<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="m15 9-6 6M9 9l6 6"/></svg>`,
  todo: () => html`<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/></svg>`,
  busy: () => html`<svg class="spin" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M21 12a9 9 0 1 1-6.2-8.6"/></svg>`,
  send: () => html`<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 7-7 7 7M12 19V5"/></svg>`,
}

/** @param {number} ms */
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

export default function Ai() {
  useMeta({ title: 'AI' })
  let live = true
  onCleanup(() => { live = false })

  const chat = reactive({
    busy: false,
    turns: /** @type {Turn[]} */ ([{
      id: 0,
      question: 'Why did DL-2043 fail?',
      step: 'Checked the delivery log',
      answer: 'Nobody was home at 10:03, so the driver left a card. Van 14 has space tomorrow between 08:00 and 12:00.',
      status: 'done',
      approval: 'pending',
    }]),
  })

  const toEnd = async () => {
    await nextTick()
    const log = document.getElementById('chat-log')
    if (log) log.scrollTop = log.scrollHeight
  }

  /** @param {string} question */
  async function ask(question) {
    if (chat.busy || !question) return
    chat.busy = true
    const [step, answer] = REPLIES[question] ?? FALLBACK
    chat.turns.push({ id: chat.turns.length, question, step: 'Thinking', answer: '', status: 'thinking', approval: '' })
    const turn = chat.turns[chat.turns.length - 1]
    toEnd()
    await wait(900)
    turn.step = step
    turn.status = 'streaming'
    for (const word of answer.split(' ')) {
      if (!live) return
      turn.answer += (turn.answer ? ' ' : '') + word
      toEnd()
      await wait(30)
    }
    turn.status = 'done'
    chat.busy = false
  }

  /** @param {any} event a SubmitEvent */
  function send(event) {
    event.preventDefault()
    /** @type {HTMLFormElement} */
    const form = event.currentTarget
    const question = String(new FormData(form).get('prompt')).trim()
    if (chat.busy) return
    form.reset()
    ask(question)
  }

  /** @param {any} event a KeyboardEvent */
  function sendOnEnter(event) {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return
    event.preventDefault()
    event.currentTarget.form.requestSubmit()
  }

  /** @param {Turn} turn @param {'approved' | 'denied'} decision */
  function decide(turn, decision) {
    turn.approval = decision
    document.getElementById('chat-log')?.focus({ preventScroll: true })
  }

  /** @param {Turn} turn */
  const approval = (turn) => {
    if (turn.approval === 'pending') return html`
      <div class="item" data-variant="outline" data-size="sm" role="group" aria-label="Approval">
        <section><h3>Rebook DL-2043?</h3><p>Tomorrow, 08:00 to 12:00.</p></section>
        <div class="row">
          <button type="button" class="btn" data-size="sm" data-variant="outline" @click="${() => decide(turn, 'denied')}">Deny</button>
          <button type="button" class="btn" data-size="sm" @click="${() => decide(turn, 'approved')}">Approve</button>
        </div>
      </div>`
    if (turn.approval === 'approved') return html`<p class="trace-line">${icon.done()}<span>Approved: DL-2043 is rebooked for tomorrow</span></p>`
    if (turn.approval === 'denied') return html`<p class="trace-line">${icon.denied()}<span>Denied: DL-2043 was not rebooked</span></p>`
    return html``
  }

  /** @param {Turn} turn */
  const message = (turn) => html`
    <div class="stack">
      <div class="message" data-align="end">
        <div><span class="visually-hidden">You</span><div class="bubble" data-variant="muted"><p>${turn.question}</p></div></div>
      </div>
      <div class="message">
        <div class="chat-reply">
          <span class="visually-hidden">Assistant</span>
          <p class="trace-line">
            ${() => (turn.status === 'thinking' ? icon.busy() : icon.done())}
            <span class="${() => (turn.status === 'thinking' ? 'shimmer' : '')}">${() => turn.step}</span>
          </p>
          <p>${() => turn.answer}</p>
          ${() => approval(turn)}
        </div>
      </div>
    </div>
  `.key(turn.id)

  return html`
    <h1>AI</h1>

    <div class="card">
      <header><h2>Assistant</h2><p>Basecoat's chat components on Arrow state. The replies are scripted, and nothing you type is sent anywhere.</p></header>
      <section class="stack">
        <div class="chat-log" id="chat-log" role="log" aria-label="Conversation" tabindex="0" aria-busy="${() => String(chat.busy)}">
          ${() => chat.turns.map(message)}
        </div>
        <div class="row" role="group" aria-label="Suggested questions">
          ${Object.keys(REPLIES).map((question) => html`<button type="button" class="btn" data-size="sm" data-variant="outline" @click="${() => ask(question)}">${question}</button>`)}
        </div>
        <form class="input-group" data-orientation="vertical" @submit="${send}">
          <textarea name="prompt" rows="2" aria-label="Message" placeholder="Ask about a delivery…" required @keydown="${sendOnEnter}"></textarea>
          <footer data-align="block-end">
            <button type="submit" class="btn chat-send" data-size="icon" aria-label="Send">${icon.send()}</button>
          </footer>
        </form>
      </section>
    </div>

    <div class="card">
      <header><h2>Agent activity</h2><p>Basecoat's trace: a plan, and a tool call that failed.</p></header>
      <section>
        <ol class="trace" role="list" aria-label="Agent activity">
          <li>
            <details open>
              <summary class="trace-line"><span>Plan: reroute van 14, 2 of 4 done</span></summary>
              <div>
                <ol class="trace" role="list" aria-label="Plan steps">
                  <li class="trace-line">${icon.done()}<span>Load today's stops</span><span class="visually-hidden">(done)</span></li>
                  <li class="trace-line">${icon.done()}<span>Check road closures</span><span class="visually-hidden">(done)</span></li>
                  <li class="trace-line">${icon.busy()}<span class="shimmer">Compare three routes</span><span class="visually-hidden">(in progress)</span></li>
                  <li class="trace-line">${icon.todo()}<span>Send the new route to the driver</span><span class="visually-hidden">(to do)</span></li>
                </ol>
              </div>
            </details>
          </li>
          <li>
            <details open>
              <summary class="trace-line" data-tone="error">${icon.denied()}<span>Failed to email Litware</span></summary>
              <div>
                <div class="code-block" data-size="sm"><pre data-wrap tabindex="0" role="region" aria-label="Error"><code>Mailbox full. Try again later.</code></pre></div>
              </div>
            </details>
          </li>
        </ol>
      </section>
    </div>
  `
}
