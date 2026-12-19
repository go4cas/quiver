import { html } from '@arrow-js/core'
import { useMeta } from '@go4cas/quiver'
import { useEventListener } from 'arrow-use'
import { toast } from '../basecoat/index.js'

export const meta = { title: 'Add-ons' }

const STATUSES = [
  ['success', 'Delivered'],
  ['error', 'Failed'],
  ['warning', 'Delayed'],
  ['active', 'Out for delivery'],
  ['waiting', 'Awaiting pickup'],
  ['disabled', 'Cancelled'],
  ['not-started', 'Scheduled'],
]

export default function AddOns() {
  useMeta({ title: 'Add-ons' })
  useEventListener(document, 'stepper:finish', (event) => {
    toast({ category: 'success', title: 'Shipment created' })
    const stepper = /** @type {any} */ (event.target)
    stepper.goTo(0)
  })

  return html`
    <h1>Add-ons</h1>

    <div class="card">
      <header><h2>Status</h2><p>status.css: seven categories for badges, progress bars and timelines.</p></header>
      <section class="stack">
        <div class="row">${STATUSES.map(([status, label]) => html`<span class="badge" data-status="${status}">${label}</span>`)}</div>
        <div class="row">${STATUSES.map(([status, label]) => html`<span class="badge" data-status="${status}" data-variant="solid">${label}</span>`)}</div>
      </section>
    </div>

    <div class="card">
      <header><h2>Timeline</h2><p>timeline.css: no JavaScript. Also as cards, alternating or horizontal.</p></header>
      <section>
        <ol class="timeline">
          <li data-status="success"><div><h3>Order placed</h3><time>07:58</time></div></li>
          <li data-status="success"><div><h3>Packed</h3><time>08:31</time><p>2 parcels, 4.2 kg.</p></div></li>
          <li data-status="active"><div><h3>Out for delivery</h3><time>09:12</time><p>Driver Sam, van 14.</p></div></li>
          <li data-status="not-started"><div><h3>Delivered</h3><time>Expected 12:00</time></div></li>
        </ol>
      </section>
    </div>

    <div class="card">
      <header><h2>Stepper</h2><p>stepper.js: registered with window.basecoat, like Basecoat's own components.</p></header>
      <section>
        <form class="stepper" aria-label="Create a shipment">
          <ol>
            <li aria-current="step"><div><h3>Sender</h3><p>Who is shipping</p></div></li>
            <li><div><h3>Recipient</h3><p>Where it goes</p></div></li>
            <li><div><h3>Review</h3><p>Check and confirm</p></div></li>
          </ol>
          <section aria-label="Step 1">
            <div role="group" class="field"><label for="sender">Sender</label><input class="input" type="text" id="sender" value="Acme Studio" /></div>
          </section>
          <section aria-label="Step 2" hidden>
            <div role="group" class="field"><label for="recipient">Recipient</label><input class="input" type="text" id="recipient" value="Fabrikam Foods" /></div>
          </section>
          <section aria-label="Step 3" hidden><p>2 parcels from Acme Studio to Fabrikam Foods.</p></section>
          <footer>
            <button type="button" class="btn" data-variant="outline" data-step="prev">Back</button>
            <button type="button" class="btn" data-step="next" data-finish-label="Create shipment">Next</button>
          </footer>
        </form>
      </section>
    </div>
  `
}
