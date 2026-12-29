// Only encrypted payloads pass through this relay. Reader and slot are independent capabilities.
const headers = {'access-control-allow-origin':'*','access-control-allow-headers':'content-type',
  'access-control-allow-methods':'POST, OPTIONS','cache-control':'no-store','content-type':'application/json'};
function reply(value,status=200){return new Response(JSON.stringify(value),{headers,status});}
export default {
  async scheduled(event,env) {
    await env.DB.prepare('DELETE FROM pairs WHERE expires <= unixepoch()').run();
  },
  async fetch(req,env) {
    const path=new URL(req.url).pathname;
    if(req.method==='OPTIONS')return reply({});
    if(req.method!=='POST'||!['/open','/send','/poll','/close'].includes(path))return reply({},404);
    if(!Number(req.headers.get('content-length'))||Number(req.headers.get('content-length'))>12500)return reply({},413);
    try {
      const {slot,reader,payload}=await req.json();
      const key=s=>typeof s==='string' && /^[a-f0-9]{48}$/.test(s);
      if(!key(slot)|| (path!=='/send' && !key(reader)))return reply({},400);
      const sql=(q,...args)=>env.DB.prepare(q).bind(...args);
      if(path==='/open'){
        const r=await sql('INSERT OR IGNORE INTO pairs(slot,reader,expires) VALUES(?,?,unixepoch()+300)',slot,reader).run();
        return r.meta.changes ? reply({ok:true}) : reply({},409);
      }
      if(path==='/send'){
        if(typeof payload!=='string'|| !/^[a-zA-Z0-9+/]{56,12000}={0,2}$/.test(payload))return reply({},400);
        const r=await sql('UPDATE pairs SET payload=? WHERE slot=? AND expires>unixepoch() AND payload IS NULL',payload,slot).run();
        return r.meta.changes ? reply({ok:true}) : reply({},410);
      }
      if(path==='/close'){
        await sql('DELETE FROM pairs WHERE slot=? AND reader=?',slot,reader).run();
        return reply({ok:true});
      }
      const row=await sql('SELECT payload FROM pairs WHERE slot=? AND reader=? AND expires>unixepoch()',slot,reader).first();
      return row ? reply({ok:true,payload:row.payload}) : reply({},410);
    } catch {return reply({},400);}
  }
};
