const $=id=>document.getElementById(id);
const root=$('root');
const persona=$('persona');
const dialog=document.querySelector('dialog');
let world, project, busy=false;

function escapeText(text) {
  return text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
}

async function request(path, data) {
  const res=await fetch(path,data ? {
    method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(data)
  }: {});
  const result=await res.json();
  if (!res.ok) throw new Error(result.error);
  return result;
}

async function run(fn) {
  if(busy) return;
  busy=true;
  persona.disabled=true;
  root.inert=true;
  $('error').textContent='';
  try { await fn(); }
  catch(error) {
    $('error').textContent=error.message+' Reload to refresh the project.';
    if(world?.actor) persona.value=world.actor.id;
    $('error').scrollIntoView({block:'nearest'});
  }
  finally { busy=false; persona.disabled=false; root.inert=false; }
}

async function load(id) {
  if(id) await request('/persona',{id});
  const next=await request('/workspace');
  if(!next.actor) return load('moss');
  const selected=next.projects.find(p=>p.id===project?.id) || next.projects[0];
  project=await request('/projects/'+selected.id);
  world=next;
  persona.replaceChildren(...world.personas.map(p=>new Option(p.label,p.id,false,p.id===world.actor.id)));
  render();
}

function editor(text, action, label, max, value='') {
  return `<form data-action="${action}">
    <label>${text}<textarea name="value" rows="3" maxlength="${max}" required>${escapeText(value)}</textarea></label>
    <button class="primary">${label}</button>
  </form>`;
}

function controls(p,owner) {
  if(p.handoff) return '<p>Approved and delivered. See the handoff notes in Documents.</p>';
  if(p.preview.approved) return owner ? editor('Handoff notes','handoff','Complete handoff',600)
    : '<p>The studio can now prepare the handoff. Switch to Studio owner to finish.</p>';
  if(owner) return p.pending.length ? editor('Updated cover headline','revise','Share new version',64,p.preview.headline)
    : '<p>Waiting for the client to review this cover. Switch to their role to leave feedback.</p>';
  if(p.pending.length) return '<p>Switch to Studio owner to revise the cover before approval.</p>';
  return `<p>Check the headline against the agreed scope. Approve this version or send feedback to the studio.</p>
    <button class="primary" id="approve">Approve preview <span>✓</span></button>
    <details><summary>Request changes</summary>${editor('What should change in the headline?','request','Send feedback',360)}</details>`;
}

function landscape() {
  return `<svg aria-hidden="true" viewBox="0 0 640 300" preserveAspectRatio="none">
    <circle cx="499" cy="101" r="50" fill="#fff6ce"/>
    <path fill="#aeb584" d="M0 220Q260 210 392 151T640 108V300H0"/>
    <path fill="#82946b" d="M0 160Q190 160 322 205T640 125V300H0"/>
    <path fill="#537259" d="M0 236Q210 118 404 236T640 204V300H0"/>
    <path fill="#314f41" d="M0 261Q233 309 435 219T640 182V300H0"/>
    <path fill="#1e3a31" d="M0 218Q146 210 278 265T640 234V300H0"/>
  </svg>`;
}

function render() {
  const p=project;
  const owner=world.actor.role==='owner';
  const {preview}=p;
  root.innerHTML=`
    <div class="crumb">Projects <span>/</span> ${p.type}
      ${owner?'<select aria-label="Choose project" id="switch"></select>':''}</div>
    <div class="bar heading"><h1>${p.name}</h1><b class="pill">${p.status}</b></div>
    <ol class="road">${p.milestones.map(m=>`
      <li class="${m.done?'done':p.active===m.id?'active':''}"><i>${m.done?'✓':m.id}</i>${m.label}</li>`).join('')}</ol>
    <div class="grid">
      <div>
        <section>
          <div class="bar"><h2>Project preview</h2><small>Version ${preview.version}</small></div>
          <div class="cover ${p.id}">${landscape()}<small>${p.name} &nbsp; / &nbsp; 01</small>
            <div>${escapeText(preview.headline)}</div>
          </div>
          <div class="bar caption">Homepage cover <span>Headline review</span></div>
        </section>
        <section><h2>Documents</h2>
          <button class="doc" data-doc="scope">Project scope <span>Confirmed &nbsp; ↗</span></button>
          ${p.handoff?'<button class="doc" data-doc="handoff">Handoff notes <span>Delivered &nbsp; ↗</span></button>':''}
        </section>
      </div>
      <div>
        <section class="decision">
          <small>${p.handoff?'Complete':p.preview.approved?'Handoff':'Review and refinement'}</small>
          <h2>${p.handoff?'Project delivered':preview.approved?'Preview approved':p.pending.length?'Headline changes':'Review the cover'}</h2>
          ${p.pending.map(r=>`<blockquote>${escapeText(r.detail)}</blockquote>`).join('')}
          ${controls(p,owner)}
        </section>
        <section><h2>Activity</h2>
          <ul>${p.events.map(row=>`<li>${row}</li>`).join('')}</ul>
          ${p.history.map(row=>`<details><summary>Preview v${row.version}</summary><p>${escapeText(row.headline)}</p>
          ${preview.feedback.filter(r=>r.version===row.version).map(r=>`<blockquote>${escapeText(r.detail)}</blockquote>`).join('')}</details>`).join('')}
        </section>
      </div>
    </div>`;
  if(owner) {
    $('switch').replaceChildren(...world.projects.map(item=>new Option(item.name,item.id,false,p.id===item.id)));
    $('switch').onchange=event=>run(async()=>{
      project=await request('/projects/'+event.target.value);
      render();
    });
  }
}

function change(action,value) {
  return run(async()=>{
    project=await request('/projects/'+project.id,{action,value,as:world.actor.id,revision:project.revision});
    render();
  });
}

persona.onchange=()=>run(()=>load(persona.value));
$('close').onclick=()=>dialog.close();
root.onclick=event=>{
  const button=event.target.closest('button');
  if(!button) return;
  if(button.id==='approve') change('approve');
  if(button.dataset.doc) {
    $('title').textContent=button.firstChild.textContent;
    $('copy').textContent=project[button.dataset.doc];
    dialog.showModal();
  }
};
root.onsubmit=event=>{
  event.preventDefault();
  change(event.target.dataset.action,new FormData(event.target).get('value'));
};
run(()=>load());
