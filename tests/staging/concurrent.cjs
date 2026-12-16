// Run from repo root with pg and @embedded-postgres/windows-x64 on NODE_PATH.
const { Client } = require('pg')
const { execFileSync } = require('node:child_process')
const { randomUUID } = require('node:crypto')
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'checkout-'))
const bin = path.join(path.dirname(require.resolve('@embedded-postgres/windows-x64')), '..','native','bin')
const password = randomUUID()
const port = 54000 + Math.floor(Math.random() * 5000)
const ctl = (...args) => execFileSync(path.join(bin,'pg_ctl.exe'),['-D',dir,'-w',...args],{windowsHide:true,stdio:'ignore'})
async function run() {
  const pw = dir + '.pw'
  fs.writeFileSync(pw,password,{flag:'wx'})
  try {
    execFileSync(path.join(bin,'initdb.exe'),['-D',dir,'-U','postgres','-A','scram-sha-256','--pwfile='+pw,'--no-locale','-E','UTF8'],{windowsHide:true})
  } finally { fs.unlinkSync(pw) }
  ctl('-l',path.join(dir,'fixture.log'),'-o','-h 127.0.0.1 -p '+port,'start')
  const clients = [1,2].map(()=>new Client({host:'127.0.0.1',port,user:'postgres',password,database:'postgres',ssl:false,statement_timeout:5000}))
  try {
    await Promise.all(clients.map(c=>c.connect()))
    const [a,b] = clients
    await a.query(`
      create role anon; create role authenticated; create role service_role bypassrls;
      create table pedidos(numero_orden text primary key, estado text, metodo_pago text, productos jsonb, total bigint);
      ${fs.readFileSync('supabase/migrations/0002_productos_catalogo.sql','utf8')}
      ${fs.readFileSync('supabase/migrations/0003_precio_bigint.sql','utf8')}
      grant all on pedidos, productos_catalogo to service_role;
      insert into productos_catalogo(id,nombre,stock,precio) values (1,'one',1,10),(2,'two',3,10);
    `)
    await a.query(fs.readFileSync('supabase/staging/checkout.sql','utf8'))
    await Promise.all(clients.map(c=>c.query('set role service_role')))
    const order = (c,id,key=randomUUID())=>c.query(
      "insert into pedidos values (gen_random_uuid(),'pendiente_pago','onvo',$1,10,gen_random_uuid(),null,$2)",
      [JSON.stringify([{id,cantidad:1,precio:10}]),key])
    const verifyWait = async () => {
      for (let i=0; i<50; i++) {
        const { rows } = await a.query('select $1::int = any(pg_blocking_pids($2)) as waiting',[a.processID,b.processID])
        if (rows[0].waiting) return
        await a.query('select pg_sleep(0.02)')
      }
      assert.fail('Expected a database lock wait')
    }
    for (const id of [1,2]) {
      const key=randomUUID()
      await a.query('begin')
      await order(a,id,key)
      const loser = assert.rejects(order(b,id,id===1?randomUUID():key),id===1?{code:'PT409'}:{code:'23505',constraint:'pedidos_checkout_intento_key'})
      await verifyWait()
      await a.query('commit')
      await loser
    }
    assert.equal((await a.query('select * from reservas_checkout')).rowCount,2)
    const releaseSql = fs.readFileSync('supabase/staging/release-onvo.sql','utf8')
    const { rows: orders } = await a.query('select numero_orden, reserva_ref from pedidos order by numero_orden')
    const release = (c,o) => c.query(releaseSql,[o.numero_orden,o.reserva_ref,'fixture: cancellation confirmed'])
    const pay = (c,o) => c.query("update pedidos set estado='pago_verificado', onvo_sesion=$2 where numero_orden=$1",[o.numero_orden,randomUUID()])
    await assert.rejects(release(a,orders[0]), {code:'42501'})
    await a.query('reset role')
    await a.query('begin')
    assert.equal((await release(a,orders[0])).rowCount,1)
    const late = assert.rejects(pay(b,orders[0]), {code:'PT409'})
    await verifyWait()
    await a.query('commit')
    await late
    assert.equal((await release(a,orders[0])).rowCount,0)

    await a.query('set role service_role')
    await b.query('reset role')
    await a.query('begin')
    assert.equal((await pay(a,orders[1])).rowCount,1)
    const stale = release(b,orders[1])
    await verifyWait()
    await a.query('commit')
    assert.equal((await stale).rowCount,0)
    const active = await a.query('select referencia from reservas_checkout where liberada is null')
    assert.deepEqual(active.rows,[{referencia:orders[1].reserva_ref}])
    console.log('Four lock waits verified: last unit, duplicate attempt and both payment/release orderings.')
  } finally {
    await Promise.allSettled(clients.map(c=>c.end()))
    ctl('-m','fast','stop')
  }
}
run().catch(e=>{console.error(e.message);process.exitCode=1})
