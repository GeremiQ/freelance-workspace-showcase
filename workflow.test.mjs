import test from 'node:test';
import assert from 'node:assert/strict';
import { workspace } from './server.mjs';
import { seed, personas, projectFor, apply, view, pendingRevisionFeedback } from './workflow.mjs';

const [owner,client,other]=personas;
function fixture() {
  const projects=seed();
  const project=projects[0];
  function act(actor,action,value,revision=project.revision) {
    return apply(projects,actor,project.id,{as:actor.id,revision,action,value});
  }
  return {project,act,projects};
}
const rejected=status=>error=>error.status===status;

test('membership and explicit project access are both required',()=>{
  const {project,projects,act}=fixture();
  assert.throws(()=>act(other,'approve'),rejected(404));
  project.clientAccess=false;
  assert.throws(()=>projectFor(projects,client,project.id),rejected(404));
  assert.equal(projectFor(projects,owner,project.id),project);
});

test('failed commands are atomic; role and state gates are independent',()=>{
  const {project,act}=fixture();
  const before=structuredClone(project);
  assert.throws(()=>act(client,'handoff','Notes'),rejected(403));
  assert.throws(()=>act(owner,'approve'),rejected(403));
  assert.throws(()=>act(owner,'request','Change'),rejected(403));
  assert.throws(()=>act(client,'revise','Headline'),rejected(403));
  assert.throws(()=>act(owner,'handoff','Too soon'),rejected(409));
  assert.throws(()=>act(client,'request',' '),rejected(400));
  assert.throws(()=>act(client,'request','x'.repeat(361)),rejected(400));
  assert.deepEqual(project,before);
});

test('stale writes, pending feedback, and the terminal state',()=>{
  const {project,act}=fixture();
  act(client,'request','Shorten');
  assert.throws(()=>act(client,'approve'),rejected(409));
  assert.throws(()=>act(owner,'revise',project.preview.headline),rejected(409));
  const revised=act(owner,'revise','Quiet places');
  assert.equal(revised.preview.version,2);
  assert.equal(revised.pending.length,0);
  assert.throws(()=>act(client,'approve',null,1),rejected(409));
  assert.equal(act(client,'approve').active,4);
  assert.throws(()=>act(client,'request','Late edit'),rejected(409));
  assert.equal(act(owner,'handoff','Finished').active,null);
  assert.throws(()=>act(owner,'handoff','Replace'),rejected(409));
  assert.equal(view(project).handoff,'Finished');
});

test('feedback for an old version does not block the current one',()=>{
  const item={version:1,kind:'refinement',addressed:false};
  assert.deepEqual(pendingRevisionFeedback({version:2,feedback:[item]}),[]);
});

test('HTTP: server scopes reads and writes to the session and rejects cross-origin requests',async t=>{
  const server=workspace();
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>server.close());
  const base='http://127.0.0.1:'+server.address().port;
  const call=(url,body,cookie='',origin=base)=>fetch(base+url,{
    method:body?'POST':'GET',headers:{origin,cookie,'content-type':'application/json'},
    body:body?JSON.stringify(body):undefined
  });
  assert.equal((await call('/projects/moss')).status,401);
  assert.equal((await call('/persona',{id:'studio'},'','null')).status,403);
  const login=await call('/persona',{id:'moss'});
  const sid=login.headers.get('set-cookie').split(';')[0];
  assert.deepEqual((await (await call('/workspace',null,sid)).json()).projects.map(p=>p.id),['moss']);
  assert.equal((await call('/projects/vale',null,sid)).status,404);
  const action={as:'moss',revision:1,action:'approve'};
  assert.equal((await call('/projects/vale',action,sid)).status,404);
  assert.equal((await call('/projects/moss',{...action,as:'studio'},sid)).status,409);
  const pair=await Promise.all([1,2].map(()=>call('/projects/moss',action,sid)));
  assert.deepEqual(pair.map(r=>r.status).sort(),[200,409]);
  await call('/persona',{id:'studio'},sid);
  assert.equal((await call('/projects/moss',null,sid)).status,401);
});
