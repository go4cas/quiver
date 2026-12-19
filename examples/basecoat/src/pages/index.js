import { html } from '@arrow-js/core'
import { useMeta } from '@go4cas/quiver'
import { toast } from '../basecoat/index.js'

export const meta = { title: 'Components' }

const REGIONS = [['eu', 'Europe (Frankfurt)'], ['us', 'US East (Virginia)'], ['af', 'Africa (Cape Town)']]

/** @returns {HTMLDialogElement} */
const dialog = () => /** @type {HTMLDialogElement} */ (document.getElementById('delete-dialog'))

function remove() {
  dialog().close()
  toast({ category: 'success', title: 'Project deleted', description: 'Just a demo.' })
}

// Basecoat's JavaScript owns aria-selected, aria-expanded, hidden and tabindex on
// these elements, so they are plain text here, never a reactive `() =>` slot.
export default function Components() {
  useMeta({ title: 'Components' })
  return html`
    <h1>Components</h1>

    <div class="card">
      <header><h2>Buttons and a dialog</h2><p>Basecoat's markup on Quiver's theme. Switch theme or mode in the header.</p></header>
      <section class="row">
        <button type="button" class="btn" @click="${() => toast({ category: 'success', title: 'Changes saved' })}">Save</button>
        <button type="button" class="btn" data-variant="secondary">Secondary</button>
        <button type="button" class="btn" data-variant="outline">Outline</button>
        <button type="button" class="btn" data-variant="ghost">Ghost</button>
        <button type="button" class="btn" data-variant="destructive" @click="${() => dialog().showModal()}">Delete project</button>
      </section>
    </div>

    <div class="card">
      <header><h2>Tabs and form fields</h2><p>Basecoat sets these up as Arrow renders them.</p></header>
      <section>
        <div class="tabs" id="settings">
          <nav role="tablist" aria-label="Settings" aria-orientation="horizontal">
            <button type="button" role="tab" id="tab-profile" aria-controls="panel-profile" aria-selected="true" tabindex="0">Profile</button>
            <button type="button" role="tab" id="tab-region" aria-controls="panel-region" aria-selected="false" tabindex="-1">Region</button>
          </nav>
          <div role="tabpanel" id="panel-profile" aria-labelledby="tab-profile" tabindex="0">
            <div class="stack">
              <div role="group" class="field"><label for="name">Name</label><input class="input" type="text" id="name" value="Acme Studio" /></div>
              <div role="group" class="field"><label for="notes">Notes</label><textarea class="textarea" id="notes">Leave at reception.</textarea></div>
            </div>
          </div>
          <div role="tabpanel" id="panel-region" aria-labelledby="tab-region" tabindex="0" hidden>
            <div role="group" class="field">
              <label id="region-label">Region</label>
              <div id="region" class="select" data-placeholder="Pick a region">
                <button type="button" id="region-trigger" style="width: 100%" aria-labelledby="region-label region-trigger" aria-haspopup="listbox" aria-expanded="false" aria-controls="region-listbox">
                  <span>Pick a region</span>
                  <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>
                </button>
                <div id="region-popover" data-popover aria-hidden="true">
                  <div role="listbox" id="region-listbox" aria-orientation="vertical" aria-labelledby="region-label">
                    ${REGIONS.map(([value, label]) => html`<div role="option" data-value="${value}">${label}</div>`)}
                  </div>
                </div>
                <input type="hidden" name="region" value="" />
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>

    <dialog id="delete-dialog" class="alert-dialog" role="alertdialog" aria-labelledby="delete-title" aria-describedby="delete-text">
      <div>
        <header>
          <h2 id="delete-title">Delete this project?</h2>
          <p id="delete-text">This cannot be undone.</p>
        </header>
        <footer>
          <button type="button" class="btn" data-variant="outline" @click="${() => dialog().close()}">Cancel</button>
          <button type="button" class="btn" data-variant="destructive" @click="${remove}">Delete</button>
        </footer>
      </div>
    </dialog>
  `
}
