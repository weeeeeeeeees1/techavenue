// Standalone disposable database only. Never accepts a connection URL.
const { PGlite } = require('@electric-sql/pglite')
const assert = require('node:assert/strict')
const fs = require('node:fs')

async function run() {
  const db = new PGlite()
  try {
    await db.exec(`
      create role anon;
      create role authenticated;
      create role service_role bypassrls;
      create table pedidos(numero_orden text primary key, estado text, metodo_pago text, productos jsonb, total bigint);
      create table productos_catalogo(id bigint primary key, stock integer, precio bigint);
      grant all on pedidos, productos_catalogo to service_role;
      insert into productos_catalogo values (1,1,10),(2,1,10);
    `)
    await db.exec(fs.readFileSync('supabase/staging/checkout.sql','utf8'))
    await db.exec(fs.readFileSync('supabase/staging/recovery.sql','utf8'))
    const preflight = fs.readFileSync('supabase/staging/preflight.sql','utf8')
    await assert.rejects(db.exec(preflight), /RLS disabled/)
    await db.exec('alter table pedidos enable row level security; alter table productos_catalogo enable row level security')
    await db.exec('grant select(url) on enlaces_checkout to anon')
    await assert.rejects(db.exec(preflight), /Review grants/)
    await db.exec('revoke select(url) on enlaces_checkout from anon')
    await db.exec(preflight)
    await db.exec('set role service_role')
    const insert = (id, product, price = 10, total = 10) =>
      db.query("insert into pedidos values ($1,'pendiente_pago','onvo',$2,$3,gen_random_uuid(),null,gen_random_uuid())",
        [id, JSON.stringify([{id:product, precio:price, cantidad:1}]), total])
    await assert.rejects(insert('A',1,11,11), {code:'PT409'})
    await assert.rejects(insert('A',1,10,9), {code:'PT409'})
    await assert.rejects(db.query(
      "insert into pedidos values ('A','recibido','anticipado',$1,20,gen_random_uuid(),null,gen_random_uuid())",
      [JSON.stringify([{ id:1, cantidad:1, precio:10 }, { id:2, cantidad:2, precio:10 }])]
    ), {code:'PT409'})
    assert.equal((await db.query('select * from reservas_checkout')).rows.length,0)
    await insert('A',1)
    const save = "insert into enlaces_checkout select reserva_ref, 'https://checkout.onvopay.com/test' from pedidos"
    await db.exec(save)
    await assert.rejects(db.exec(save), {code:'23505'})
    await assert.rejects(db.exec('delete from enlaces_checkout'), {code:'42501'})
    await db.exec('reset role; set role anon')
    await assert.rejects(db.exec('select * from enlaces_checkout'), {code:'42501'})
    await db.exec('reset role; set role service_role')
    await db.exec('update productos_catalogo set stock=1')
    await assert.rejects(insert('B',1), {code:'PT409'})
    await insert('B',2)
    await assert.rejects(db.exec("update pedidos set estado='pago_verificado'"), {code:'PT409'})
    const pay = id => db.query("update pedidos set estado='pago_verificado', onvo_sesion='cs' where numero_orden=$1 and estado='pendiente_pago'",[id])
    assert.equal((await pay('A')).affectedRows,1)
    assert.equal((await pay('A')).affectedRows,0)
    await assert.rejects(pay('B'), {code:'23505'})
    await assert.rejects(insert('C',1), {code:'PT409'})
    await db.exec("reset role; update reservas_checkout set liberada=now(), motivo='expired' where producto=2; set role service_role")
    await assert.rejects(pay('B'), {code:'PT409'})
    await insert('C',2)
    const queue = await db.query(fs.readFileSync('supabase/staging/review.sql','utf8'))
    assert.deepEqual(queue.rows.map(r=>r.numero_orden).sort(), ['A','C'])
    await db.exec('update productos_catalogo set stock=2')
    await db.query("insert into pedidos values ('D','pendiente_pago','onvo',$1,20,gen_random_uuid(),null,gen_random_uuid())",
      [JSON.stringify([1,2].map(id=>({id,cantidad:1,precio:10})))])
    await db.exec('reset role')
    const ref = (await db.query("select reserva_ref from pedidos where numero_orden='D'")).rows[0].reserva_ref
    const release = (id,reason) => db.query(fs.readFileSync('supabase/staging/release-onvo.sql','utf8'),[id,ref,reason])
    assert.equal((await release('C','cancelled')).affectedRows,0)
    assert.equal((await release('D',' \t')).affectedRows,0)
    await db.exec('begin')
    assert.equal((await release('D','expired')).rows.length,2)
    await db.exec('rollback')
    assert.deepEqual((await release('D','cancelled')).rows.map(r=>r.producto).sort(),[1,2])
    assert.equal((await release('D','retry')).rows.length,0)
    console.log('Reservation fixtures passed')
  } finally {
    await db.close()
  }
}
run().catch(error => { console.error(error.stack, error.actual?.message, error.actual?.where); process.exitCode = 1 })
