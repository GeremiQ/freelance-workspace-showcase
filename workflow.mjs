export const personas = [
  { id:'studio', role:'owner', label:'Studio owner' },
  { id:'moss', role:'client', label:'Client · Moss' },
  { id:'vale', role:'client', label:'Client · Vale' }
];

export function seed() {
  return [
    project('moss','Moss Fieldnotes','Editorial website','A field guide to the quiet places.',
      'Build a responsive journal with a cover, a field index and individual stories. The cover should lead readers directly to the newest story.'),
    project('vale','Vale Editions','Digital catalogue','Objects for everyday rituals.',
      'Design a collection browser with a seasonal cover, filters by material and a detailed view for each object.')
  ];
}

function project(id, name, type, headline, scope) {
  return {
    id, name, type, scope, clientId:id, clientAccess:true, revision:1,
    milestones:['Kickoff','Build','Review and refinement','Handoff'].map((label,i)=>({
      id:i+1, label, done:i<2
    })),
    preview:{ version:1, headline, approved:false, feedback:[] },
    history:[], events:['Studio shared preview v1','Client confirmed the project scope']
  };
}

function requireRule(condition, message, status=409) {
  if (!condition) throw Object.assign(new Error(message), { status });
}

// Adapted project membership check: fixture IDs replace production identities.
function visible(project, actor) {
  return actor.role==='owner' ||
    (actor.role==='client' && project.clientAccess && project.clientId===actor.id);
}

export function projectFor(projects, actor, id) {
  const project = projects.find(item=>item.id===id);
  requireRule(project && visible(project,actor), 'Project unavailable.',404);
  return project;
}

export function listProjects(projects, actor) {
  return projects.filter(p=>visible(p,actor)).map(({id,name})=>({id,name}));
}

// Version-scoped refinement rule shared with the full workspace.
export const pendingRevisionFeedback=preview=>(preview?.feedback || []).filter(row=>
  row.version===preview.version && row.kind==='refinement' && !row.addressed);

export function view(project) {
  const active = project.milestones.find(row=>!row.done);
  const pending = pendingRevisionFeedback(project.preview);
  const status = !active ? 'Handed off' : project.preview.approved ? 'Approved'
    : pending.length ? 'Changes requested' : 'Awaiting approval';
  return {...project, status, pending, active:active?.id ?? null};
}

function checkedText(value, max) {
  requireRule(typeof value==='string' && value.trim() && value.length<=max,
    `Enter between 1 and ${max} characters.`,400);
  return value.trim();
}

// No asynchronous gap between reading the current revision and committing a change.
export function apply(projects, actor, id, input) {
  const project=projectFor(projects,actor,id);
  requireRule(input && typeof input==='object' && !Array.isArray(input),'Invalid command.',400);
  const {action,revision,value,as}=input;
  const {preview}=project;
  const owner=actor.role==='owner';
  requireRule(as===actor.id && revision===project.revision,
    'The project or role changed. Refresh before continuing.');
  requireRule(!project.handoff,'Handoff is complete.');
  const pending=pendingRevisionFeedback(preview);

  switch(action) {
    case 'request':
      requireRule(!owner,'Only the client can request changes.',403);
      requireRule(!preview.approved,'This preview is already approved.');
      preview.feedback.push({version:preview.version, kind:'refinement',
        detail:checkedText(value,360), addressed:false});
      project.events.unshift(`Client requested changes on v${preview.version}`);
      break;
    case 'revise': {
      requireRule(owner,'Only the owner can revise the cover.',403);
      requireRule(!preview.approved && pending.length,'No changes are pending.');
      const headline=checkedText(value,64);
      requireRule(headline!==preview.headline,'Change the headline before sharing.');
      project.history.push({version:preview.version,headline:preview.headline});
      for(const item of pending) item.addressed=true;
      preview.version++;
      preview.headline=headline;
      project.events.unshift(`Studio shared preview v${preview.version}`);
      break;
    }
    case 'approve':
      requireRule(!owner,'Only the client can approve.',403);
      requireRule(!preview.approved && !pending.length,'Approval is unavailable.');
      preview.approved=true;
      project.milestones[2].done=true;
      project.events.unshift(`Client approved preview v${preview.version}`);
      break;
    case 'handoff':
      requireRule(owner,'Only the owner can complete handoff.',403);
      requireRule(preview.approved && project.milestones.slice(0,3).every(row=>row.done),
        'Client approval is required.');
      project.handoff=checkedText(value,600);
      project.milestones[3].done=true;
      project.events.unshift(`Studio delivered the handoff for v${preview.version}`);
      break;
    default: requireRule(false,'Unknown action.',400);
  }
  project.revision++;
  return view(project);
}
