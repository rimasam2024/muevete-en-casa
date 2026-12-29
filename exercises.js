// Lista cerrada, escrita a mano. Ningún ejercicio carga el hombro: sin manos en el suelo,
// sin brazos en alto ni hacia atrás y sin peso en las manos.
// place: 'silla' | 'pie' | 'suelo'. avoid: 'knee' | 'back' | 'balance'.
const two = (n) => [`${n}-1.svg`, `${n}-2.svg`];

export const EXERCISES = [
  { id: 'marcha-sentada', name: 'Marcha en la silla', place: 'silla', avoid: [], unit: 's', base: 30, inc: 5, sets: 2, frames: two('marcha-sentada'),
    steps: ['Siéntate con la espalda recta, lejos del respaldo.', 'Sube una rodilla y luego la otra, sin prisa.', 'Deja los brazos descansando sobre los muslos.'] },
  { id: 'talones-sentada', name: 'Talones arriba, sentada', place: 'silla', avoid: [], unit: 'rep', base: 12, inc: 2, sets: 2, frames: two('talones-sentada'),
    steps: ['Pies apoyados, separados como las caderas.', 'Sube los talones dejando las puntas en el suelo.', 'Aguanta un segundo y baja despacio.'] },
  { id: 'puntas-sentada', name: 'Puntas arriba, sentada', place: 'silla', avoid: [], unit: 'rep', base: 12, inc: 2, sets: 2, frames: two('puntas-sentada'),
    steps: ['Pies apoyados en el suelo.', 'Levanta las puntas dejando los talones quietos.', 'Baja despacio.'] },
  { id: 'extension-rodilla', name: 'Estirar la rodilla', place: 'silla', avoid: [], unit: 'rep', base: 8, inc: 2, sets: 2, frames: two('extension-rodilla'),
    steps: ['Siéntate bien, con los pies en el suelo.', 'Estira una pierna hasta donde llegues cómoda y bájala.', 'Haz todas con una pierna y luego con la otra.'] },
  { id: 'apretar-cojin', name: 'Apretar un cojín', place: 'silla', avoid: [], unit: 'rep', base: 8, inc: 2, sets: 2, frames: two('apretar-cojin'),
    steps: ['Coloca un cojín entre las rodillas.', 'Apriétalo mientras sueltas el aire, 3 segundos.', 'Afloja sin que se caiga.'] },
  { id: 'abrir-rodillas', name: 'Abrir rodillas con banda', place: 'silla', avoid: [], band: true, unit: 'rep', base: 10, inc: 2, sets: 2, frames: two('abrir-rodillas'),
    steps: ['Siéntate con la banda justo encima de las rodillas.', 'Separa las rodillas sin mover los pies.', 'Vuelve despacio, controlando la banda.'] },
  { id: 'sentarse', name: 'Levantarse de la silla', place: 'silla', avoid: ['knee'], unit: 'rep', base: 6, inc: 2, sets: 2, frames: two('sentarse'),
    steps: ['Usa una silla firme, sin ruedas, apoyada contra la pared.', 'Manos sobre los muslos sin empujar. Inclínate adelante y levántate.', 'Siéntate despacio, sin dejarte caer.'] },
  { id: 'talones-pie', name: 'Talones arriba, de pie', place: 'pie', avoid: [], hand: true, unit: 'rep', base: 10, inc: 2, sets: 2, frames: two('talones-pie'),
    steps: ['De pie detrás de la silla, con la mano {mano} en el respaldo.', 'Sube sobre las puntas.', 'Baja despacio.'] },
  { id: 'sentadilla-pared', name: 'Sentadilla en la pared', place: 'pie', avoid: ['knee'], unit: 's', base: 15, inc: 5, sets: 2, frames: two('sentadilla-pared'),
    steps: ['Apoya la espalda en la pared, con los pies adelantados.', 'Baja un poco, solo hasta donde estés cómoda.', 'Respira y aguanta. Brazos sueltos a los lados.'] },
  { id: 'escalon', name: 'Subir un escalón', place: 'pie', avoid: ['knee', 'balance'], step: true, unit: 'rep', base: 8, inc: 2, sets: 2, frames: two('escalon'),
    steps: ['Usa un escalón bajo y firme, cerca de una pared.', 'Sube un pie, luego el otro, y baja igual.', 'Cambia de pierna a mitad de la serie.'] },
  { id: 'puente', name: 'Puente de glúteo', place: 'suelo', avoid: [], unit: 'rep', base: 8, inc: 2, sets: 2, frames: two('puente'),
    steps: ['Boca arriba, rodillas dobladas y brazos relajados a los lados.', 'Sube la cadera apretando los glúteos.', 'Baja despacio. No empujes con los brazos.'] },
  { id: 'puente-banda', name: 'Puente con banda', place: 'suelo', avoid: [], band: true, unit: 'rep', base: 8, inc: 2, sets: 2, frames: two('puente-banda'),
    steps: ['Boca arriba, con la banda encima de las rodillas.', 'Mantén las rodillas separadas y sube la cadera.', 'Baja despacio. No empujes con los brazos.'] },
  { id: 'puente-marcha', name: 'Puente con marcha', place: 'suelo', avoid: ['back', 'balance'], unit: 'rep', base: 6, inc: 2, sets: 2, frames: two('puente-marcha'),
    steps: ['Sube la cadera como en el puente.', 'Levanta un pie un poco y luego el otro.', 'Si la cadera se cae, descansa abajo.'] },
];

export const byId = (id) => EXERCISES.find((e) => e.id === id);
