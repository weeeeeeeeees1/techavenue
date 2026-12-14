const H = Math.PI / 2

export const CATEGORIAS = [
  { href: '/categoria/componentes?sub=gpu',              label: 'Tarjetas Gráficas', desc: 'Placas de video para gaming y edición',       model: '/models/gpu.glb',
    area: 'gpu', view: [0.22, -0.36, 0.42] },
  { href: '/categoria/componentes?sub=placas-madre',     label: 'Tarjetas Madre',    desc: 'Placas madre para todo tipo de socket',        model: '/models/motherboard.glb',    rotation: [H, 0, 0],
    area: 'board', view: [0.2, -0.36, -0.16] },
  { href: '/categoria/componentes?sub=cpu',               label: 'Procesadores',      desc: 'CPUs Intel y AMD de última generación',        model: '/models/cpu.glb',            rotation: [-H, 0, Math.PI],
    area: 'cpu', view: [0.44, 0.28, 0.45] },
  { href: '/categoria/componentes?sub=almacenamiento',   label: 'Almacenamiento',    desc: 'Discos SSD, NVMe y HDD',                       model: '/models/almacenamiento.glb', rotation: [-H, 0, 0],
    area: 'storage', view: [0.24, -0.24, 0.34] },
  { href: '/categoria/componentes?sub=fuentes-de-poder', label: 'Fuentes de Poder',  desc: 'Fuentes de poder certificadas',                model: '/models/fuentedepoder.glb',
    area: 'power', view: [0.3, -0.52, 0] },
  { href: '/categoria/componentes?sub=refrigeracion',    label: 'Enfriamiento',      desc: 'Coolers, AIO y ventiladores',                  model: '/models/cooling.glb',
    area: 'cooling', view: [0.48, 0.32, -0.16] },
  { href: '/categoria/perifericos',                       label: 'Periféricos',       desc: 'Mouse, teclados, monitores, headsets',         model: '/models/perifericos.glb',
    area: 'gear', view: [0.24, -0.28, 0] },
  { href: '/categoria/hogar',                             label: 'Hogar',             desc: 'Electrodomésticos y tecnología para el hogar', model: '/models/redes.glb',
    area: 'home', view: [0.36, 0.42, 0] },
]
