import React, { useEffect, useState } from 'react';

const API = import.meta.env.VITE_API_BASE || '/api';

export default function App() {
  const [user] = useState({ id: 'user-1', name: 'Amina' });
  const [consents, setConsents] = useState([]);
  const [audit, setAudit] = useState([]);
  const [modal, setModal] = useState(false);
  const [request, setRequest] = useState({ org: 'org-loanco', purpose: 'loan_assessment', fields: ['name','transactions','bvn'] });

  useEffect(()=>{ loadState(); }, []);

  async function loadState() {
    const r1 = await fetch(API + '/consents/' + user.id);
    const cs = await r1.json();
    setConsents(cs);
    const r2 = await fetch(API + '/audit');
    const a = await r2.json();
    setAudit(a);
  }

  async function grantConsent({ fields, purpose, org, expiresDays=90 }) {
    const res = await fetch(API + '/consent', { method:'POST', headers:{'content-type':'application/json'}, body: JSON.stringify({ userId:user.id, org, purpose, fields, expiresDays }) });
    const data = await res.json();
    await loadState();
    setModal(false);
    alert('Consent granted. Token issued (server-side).');
  }

  async function revokeConsent(consentId) {
    await fetch(API + '/revoke', { method:'POST', headers:{'content-type':'application/json'}, body: JSON.stringify({ consentId, actor: user.id }) });
    await loadState();
  }

  async function orgAccessDemo(consentId) {
    const c = consents.find(x=>x.id===consentId);
    if (!c) { alert('no consent'); return; }
    const res = await fetch(API + '/access', { method:'POST', headers:{'content-type':'application/json'}, body: JSON.stringify({ token: c.token }) });
    const data = await res.json();
    await loadState();
    if (data.allowed) alert('Access allowed (consent valid)');
    else alert('Access denied — alerts: ' + (data.alerts||[]).join(', '));
  }

  return (
    <div className="min-h-screen p-6">
      <div className="max-w-4xl mx-auto bg-white p-6 rounded shadow">
        <header className="flex justify-between items-center mb-4"><h1 className="text-xl font-bold">MyDataTrust — Demo</h1><div>Logged in as {user.name}</div></header>
        <div className="grid md:grid-cols-2 gap-4">
          <section>
            <h2 className="font-semibold">Consent Requests</h2>
            <p className="text-sm text-gray-600">Simulate incoming consent request from an organization.</p>
            <div className="mt-2">
              <label className="block text-xs">Organization</label>
              <input value={request.org} onChange={e=>setRequest({...request, org:e.target.value})} className="w-full p-2 border rounded mt-1" />
            </div>
            <div className="mt-2">
              <label className="block text-xs">Purpose</label>
              <input value={request.purpose} onChange={e=>setRequest({...request, purpose:e.target.value})} className="w-full p-2 border rounded mt-1" />
            </div>
            <div className="mt-2">
              <label className="block text-xs">Fields (comma)</label>
              <input value={request.fields.join(',')} onChange={e=>setRequest({...request, fields: e.target.value.split(',').map(s=>s.trim())})} className="w-full p-2 border rounded mt-1" />
            </div>
            <div className="flex gap-2 mt-3">
              <button onClick={()=>setModal(true)} className="px-3 py-2 bg-blue-600 text-white rounded">Request Consent</button>
              <button onClick={async ()=>{ await fetch(API + '/audit'); await loadState(); alert('refreshed'); }} className="px-3 py-2 border rounded">Refresh</button>
            </div>
          </section>

          <section>
            <h2 className="font-semibold">Transparency Dashboard</h2>
            <p className="text-sm text-gray-600">Your active and past consents, plus an access timeline.</p>

            <div className="mt-3">
              <h3 className="text-sm font-medium">Active Consents</h3>
              <ul className="mt-2 space-y-2">
                {consents.map(c=>(
                  <li key={c.id} className="p-2 border rounded flex justify-between items-start">
                    <div>
                      <div className="font-semibold">{c.org} — {c.purpose}</div>
                      <div className="text-xs text-gray-600">Fields: {c.fields.join(', ')}</div>
                      <div className="text-xs text-gray-500">Expires: {new Date(c.expires).toLocaleString()}</div>
                      {c.revoked && <div className="text-xs text-red-600">Revoked at {c.revokedAt}</div>}
                    </div>
                    <div className="flex flex-col gap-2">
                      <button onClick={()=>orgAccessDemo(c.id)} className="px-2 py-1 border rounded text-sm">Sim Access</button>
                      {!c.revoked && <button onClick={()=>revokeConsent(c.id)} className="px-2 py-1 bg-red-600 text-white rounded text-sm">Revoke</button>}
                    </div>
                  </li>
                ))}
                {consents.length===0 && <li className="text-sm text-gray-500">No consents yet.</li>}
              </ul>
            </div>

            <div className="mt-4">
              <h3 className="text-sm font-medium">Audit Timeline</h3>
              <ul className="mt-2 space-y-2 max-h-40 overflow-auto">
                {audit.map(a=>(
                  <li key={a.id} className="text-xs border-b py-1">
                    <div><strong>{a.action}</strong> — {a.org || a.actor}</div>
                    <div className="text-gray-500">{new Date(a.ts).toLocaleString()}</div>
                  </li>
                ))}
                {audit.length===0 && <li className="text-sm text-gray-500">No audit events yet.</li>}
              </ul>
            </div>
          </section>
        </div>

        {modal && (
          <div className="fixed inset-0 flex items-center justify-center bg-black/40">
            <div className="bg-white p-6 rounded w-96">
              <h3 className="font-semibold">Consent Request</h3>
              <p className="text-sm text-gray-600">{request.org} requests access for <strong>{request.purpose}</strong></p>
              <div className="mt-2">
                <label className="block text-xs">Fields requested</label>
                <ul className="list-disc pl-5">
                  {request.fields.map(f=> <li key={f}>{f}</li>)}
                </ul>
              </div>
              <div className="mt-2">
                <label className="block text-xs">Expires (days)</label>
                <input id="expdays" defaultValue={90} type="number" className="w-full p-2 border rounded mt-1" />
              </div>
              <div className="flex gap-2 justify-end mt-3">
                <button onClick={()=>setModal(false)} className="px-3 py-1 border rounded">Cancel</button>
                <button onClick={async ()=>{ const d = Number(document.getElementById('expdays').value||90); await grantConsent({...request, expiresDays:d}); }} className="px-3 py-1 bg-green-600 text-white rounded">Grant</button>
              </div>
            </div>
          </div>
        )}
        <footer className="text-xs text-gray-500 mt-4">Demo ready for hackathon. For production, set a strong JWT_SECRET in server/.env and move DB to managed RDS.</footer>
      </div>
    </div>
  );
}
