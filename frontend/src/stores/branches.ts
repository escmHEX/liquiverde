export type Branch = { name: string; sector: string; city: string; point: [number, number] }
// Illustrative sectors in Chile. No location or store metadata comes from the user.
const data: [string, string, string, number, number][] = [
  ['Santiago Centro', 'Paseo Ahumada', 'Santiago', -33.4402, -70.6509],
  ['Providencia', 'Pedro de Valdivia', 'Providencia', -33.4257, -70.6126],
  ['Estación Central', 'Alameda', 'Estación Central', -33.4519, -70.681],
  ['Ñuñoa', 'Plaza Ñuñoa', 'Ñuñoa', -33.4554, -70.595],
  ['Recoleta', 'Patronato', 'Recoleta', -33.4305, -70.6444],
  ['Las Condes', 'Escuela Militar', 'Las Condes', -33.4144, -70.5855],
  ['San Miguel', 'Gran Avenida', 'San Miguel', -33.4865, -70.6509],
  ['La Florida', 'Vicuña Mackenna', 'La Florida', -33.519, -70.6],
  ['Maipú', 'Plaza de Maipú', 'Maipú', -33.5103, -70.7574],
  ['Puente Alto', 'Av. Concha y Toro', 'Puente Alto', -33.606, -70.575],
  ['Arica', 'Paseo 21 de Mayo', 'Arica', -18.479, -70.317],
  ['Iquique', 'Paseo Baquedano', 'Iquique', -20.22, -70.149],
  ['Antofagasta', 'Av. Brasil', 'Antofagasta', -23.654, -70.4],
  ['Copiapó', 'Plaza de Armas', 'Copiapó', -27.366, -70.332],
  ['La Serena', 'La Recova', 'La Serena', -29.901, -71.246],
  ['Coquimbo', 'Av. Costanera', 'Coquimbo', -29.957, -71.334],
  ['Viña del Mar', 'Av. Libertad', 'Viña del Mar', -33.018, -71.549],
  ['Valparaíso', 'Plaza Victoria', 'Valparaíso', -33.046, -71.62],
  ['Rancagua', 'Paseo Independencia', 'Rancagua', -34.17, -70.742],
  ['Talca', 'Calle 1 Sur', 'Talca', -35.426, -71.661],
  ['Chillán', 'Mercado Central', 'Chillán', -36.61, -72.102],
  ['Concepción', 'Paseo Barros Arana', 'Concepción', -36.827, -73.051],
  ['Temuco', 'Av. Alemania', 'Temuco', -38.734, -72.615],
  ['Valdivia', 'Av. Picarte', 'Valdivia', -39.817, -73.24],
  ['Puerto Montt', 'Costanera', 'Puerto Montt', -41.47, -72.94],
  ['Coyhaique', 'Plaza de Armas', 'Coyhaique', -45.571, -72.069],
  ['Punta Arenas', 'Plaza Muñoz Gamero', 'Punta Arenas', -53.163, -70.908],
]
export const branches: Branch[] = data.map(([name, sector, city, lat, lng]) => ({
  name,
  sector,
  city,
  point: [lat, lng],
}))
export const normalize = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
