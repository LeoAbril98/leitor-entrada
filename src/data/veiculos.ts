/**
 * Consulta de furação e cubo por carro (aba Carros do Estoque).
 * Lista inicial com os carros mais comuns; "conferir" marca dados que ainda precisam ser checados.
 * Para corrigir ou incluir: edite as linhas abaixo (furação como '4x100' ou '5x114,3'; cubo em mm).
 */
export type Veiculo = {
    marca: string;
    modelo: string;
    anos?: string;
    furacao: string;
    cubo?: number;
    obs?: string;
    conferir?: boolean;
};

const v = (marca: string, modelo: string, anos: string, furacao: string, cubo?: number, extra: Partial<Veiculo> = {}): Veiculo =>
    ({ marca, modelo, anos, furacao, cubo, ...extra });

export const VEICULOS: Veiculo[] = [
    // Chevrolet
    v('Chevrolet', 'Onix', '2012–2019', '4x100', 56.6),
    v('Chevrolet', 'Onix / Onix Plus', '2020–', '4x100', 56.6),
    v('Chevrolet', 'Prisma', '2013–2019', '4x100', 56.6),
    v('Chevrolet', 'Celta', '2000–2015', '4x100', 56.6),
    v('Chevrolet', 'Corsa / Classic', '1994–2016', '4x100', 56.6),
    v('Chevrolet', 'Agile', '2009–2014', '4x100', 56.6),
    v('Chevrolet', 'Cobalt', '2011–2019', '4x100', 56.6),
    v('Chevrolet', 'Spin', '2012–', '4x100', 56.6),
    v('Chevrolet', 'Montana', '2010–2021', '4x100', 56.6),
    v('Chevrolet', 'Astra', '1998–2011', '4x100', 56.6),
    v('Chevrolet', 'Cruze', '2011–', '5x105', 56.6),
    v('Chevrolet', 'Tracker', '2013–2019', '5x105', 56.6),
    v('Chevrolet', 'Tracker', '2020–', '5x105', 56.6, { conferir: true }),
    v('Chevrolet', 'Montana (nova)', '2023–', '5x105', 56.6, { conferir: true }),
    v('Chevrolet', 'S10 / Trailblazer', '2012–', '6x139,7', undefined, { conferir: true }),

    // Volkswagen
    v('Volkswagen', 'Gol / Voyage / Parati', '1994–2013', '4x100', 57.1),
    v('Volkswagen', 'Gol / Voyage', '2008–2023', '4x100', 57.1),
    v('Volkswagen', 'Saveiro', '1998–', '4x100', 57.1),
    v('Volkswagen', 'Fox / CrossFox / SpaceFox', '2003–2021', '4x100', 57.1),
    v('Volkswagen', 'Up!', '2014–2021', '4x100', 57.1),
    v('Volkswagen', 'Polo / Polo Sedan', '2002–2014', '4x100', 57.1, { conferir: true }),
    v('Volkswagen', 'Polo / Virtus', '2017–', '5x100', 57.1),
    v('Volkswagen', 'T-Cross', '2019–', '5x100', 57.1),
    v('Volkswagen', 'Nivus', '2020–', '5x100', 57.1),
    v('Volkswagen', 'Golf (IV)', '1999–2013', '5x100', 57.1, { obs: 'Algumas versões 1.6 têm 4x100', conferir: true }),
    v('Volkswagen', 'Golf (VII) / GTI', '2013–2019', '5x112', 57.1),
    v('Volkswagen', 'Jetta', '2011–', '5x112', 57.1),
    v('Volkswagen', 'Tiguan / Taos', '2009–', '5x112', 57.1),
    v('Volkswagen', 'Amarok', '2010–', '5x120', 65.1),
    v('Volkswagen', 'Fusca', '1959–1996', '4x130', 78.6, { conferir: true }),

    // Fiat
    v('Fiat', 'Uno / Mille', '1984–2021', '4x98', 58.1),
    v('Fiat', 'Palio / Siena / Weekend', '1996–2018', '4x98', 58.1),
    v('Fiat', 'Grand Siena', '2012–2021', '4x98', 58.1),
    v('Fiat', 'Strada', '1998–2020', '4x98', 58.1),
    v('Fiat', 'Strada (nova)', '2020–', '4x98', 58.1),
    v('Fiat', 'Idea / Punto / Linea', '2005–2017', '4x98', 58.1),
    v('Fiat', 'Doblò', '2001–2021', '4x98', 58.1, { conferir: true }),
    v('Fiat', 'Mobi', '2016–', '4x98', 58.1),
    v('Fiat', 'Argo / Cronos', '2017–', '4x98', 58.1),
    v('Fiat', 'Pulse / Fastback', '2021–', '4x98', 58.1, { conferir: true }),
    v('Fiat', 'Toro', '2016–', '5x110', 65.1),
    v('Fiat', 'Fiorino', '1988–', '4x98', 58.1),

    // Ford
    v('Ford', 'Ka', '1997–2021', '4x108', 63.4),
    v('Ford', 'Fiesta', '1996–2019', '4x108', 63.4),
    v('Ford', 'EcoSport', '2003–2022', '4x108', 63.4),
    v('Ford', 'Escort', '1983–2003', '4x108', 63.4),
    v('Ford', 'Focus', '2000–2008', '4x108', 63.4),
    v('Ford', 'Focus', '2009–2019', '5x108', 63.4),
    v('Ford', 'Fusion', '2006–2020', '5x108', 63.4, { conferir: true }),
    v('Ford', 'Ranger', '2012–', '6x139,7', 93.1),

    // Hyundai e Kia
    v('Hyundai', 'HB20 / HB20S / HB20X', '2012–', '4x100', 54.1),
    v('Hyundai', 'Creta', '2017–', '5x114,3', 67.1),
    v('Hyundai', 'i30', '2009–2018', '5x114,3', 67.1),
    v('Hyundai', 'ix35 / Tucson', '2005–', '5x114,3', 67.1),
    v('Kia', 'Picanto', '2004–', '4x100', 54.1),
    v('Kia', 'Cerato', '2009–', '5x114,3', 67.1),
    v('Kia', 'Sportage', '2005–', '5x114,3', 67.1),

    // Toyota
    v('Toyota', 'Etios', '2012–2021', '4x100', 54.1),
    v('Toyota', 'Yaris', '2018–', '4x100', 54.1),
    v('Toyota', 'Corolla', '1998–2002', '4x100', 54.1),
    v('Toyota', 'Corolla', '2003–', '5x114,3', 60.1),
    v('Toyota', 'Corolla Cross', '2021–', '5x114,3', 60.1),
    v('Toyota', 'RAV4', '2006–', '5x114,3', 60.1),
    v('Toyota', 'Hilux / SW4', '2005–', '6x139,7', 106.1),

    // Honda
    v('Honda', 'Fit', '2003–2021', '4x100', 56.1),
    v('Honda', 'City', '2009–', '4x100', 56.1),
    v('Honda', 'WR-V', '2017–2022', '4x100', 56.1),
    v('Honda', 'Civic', '1996–2006', '4x100', 56.1),
    v('Honda', 'Civic', '2006–', '5x114,3', 64.1),
    v('Honda', 'HR-V', '2015–', '5x114,3', 64.1),
    v('Honda', 'CR-V', '2007–', '5x114,3', 64.1),

    // Nissan
    v('Nissan', 'March', '2011–2020', '4x100', 60.1),
    v('Nissan', 'Versa', '2011–', '4x100', 60.1),
    v('Nissan', 'Livina', '2009–2014', '4x100', 60.1),
    v('Nissan', 'Kicks', '2016–', '4x100', 60.1, { conferir: true }),
    v('Nissan', 'Sentra', '2007–', '5x114,3', 66.1),
    v('Nissan', 'Frontier', '2017–', '6x114,3', 66.1),

    // Renault
    v('Renault', 'Clio', '1999–2016', '4x100', 60.1),
    v('Renault', 'Sandero / Logan', '2007–', '4x100', 60.1),
    v('Renault', 'Duster', '2011–', '4x100', 60.1, { obs: 'Versões 4x4 podem ter 5x114,3', conferir: true }),
    v('Renault', 'Oroch', '2015–', '4x100', 60.1, { conferir: true }),

    // Peugeot e Citroën
    v('Peugeot', '206 / 207', '1999–2015', '4x108', 65.1),
    v('Peugeot', '208 / 2008', '2013–', '4x108', 65.1),
    v('Peugeot', '308 / 408', '2011–2020', '4x108', 65.1),
    v('Citroën', 'C3 / C3 Aircross', '2003–', '4x108', 65.1),
    v('Citroën', 'C4 Cactus', '2018–', '4x108', 65.1),
    v('Citroën', 'C4 / C4 Lounge', '2007–2020', '4x108', 65.1),

    // Jeep e Mitsubishi
    v('Jeep', 'Renegade', '2015–', '5x110', 65.1),
    v('Jeep', 'Compass', '2016–', '5x110', 65.1),
    v('Jeep', 'Commander', '2021–', '5x110', 65.1),
    v('Jeep', 'Wrangler', '2007–', '5x127', 71.5),
    v('Mitsubishi', 'L200 Triton', '2007–', '6x139,7', 67.1),
    v('Mitsubishi', 'ASX / Outlander', '2010–', '5x114,3', 67.1),

    // Antigos (dados a conferir)
    v('Chevrolet', 'Opala / Caravan', '1969–1992', '5x114,3', undefined, { conferir: true }),
    v('Chevrolet', 'Chevette / Marajó', '1973–1993', '4x100', undefined, { conferir: true }),
    v('Chevrolet', 'Monza / Kadett / Ipanema', '1982–1998', '4x100', 56.6, { conferir: true }),
    v('Chevrolet', 'C10 / C20 / D20 / Veraneio', '1964–1996', '6x139,7', undefined, { conferir: true }),
    v('Ford', 'Maverick', '1973–1979', '5x114,3', undefined, { conferir: true }),
    v('Dodge', 'Dart / Charger / Magnum', '1969–1981', '5x114,3', undefined, { conferir: true }),
    v('Volkswagen', 'Brasília / Variant / TL / SP2', '1969–1982', '4x130', undefined, { conferir: true }),
    v('Volkswagen', 'Kombi', '1976–2013', '5x112', undefined, { conferir: true }),
    v('Volkswagen', 'Santana / Quantum / Passat (antigo)', '1974–2006', '4x100', 57.1, { conferir: true }),
    v('Fiat', '147 / Spazio / Oggi / Panorama', '1976–1987', '4x98', undefined, { conferir: true }),

    // Chineses (dados a conferir)
    v('BYD', 'Dolphin', '2023–', '5x114,3', undefined, { conferir: true }),
    v('BYD', 'Dolphin Mini', '2024–', '4x100', undefined, { conferir: true }),
    v('BYD', 'Seal', '2023–', '5x114,3', undefined, { conferir: true }),
    v('BYD', 'Yuan Plus / Song Plus / Song Pro', '2022–', '5x114,3', undefined, { conferir: true }),
    v('BYD', 'King', '2024–', '5x114,3', undefined, { conferir: true }),
    v('BYD', 'Shark', '2025–', '6x139,7', undefined, { conferir: true }),
    v('GWM', 'Haval H6', '2023–', '5x114,3', undefined, { conferir: true }),
    v('GWM', 'Haval Jolion', '2024–', '5x114,3', undefined, { conferir: true }),
    v('GWM', 'Poer / Tank 300', '2024–', '6x139,7', undefined, { conferir: true }),
    v('Caoa Chery', 'Tiggo 2 / Tiggo 3X', '2017–', '4x100', undefined, { conferir: true }),
    v('Caoa Chery', 'Tiggo 5X / Tiggo 7 / Tiggo 8', '2019–', '5x108', undefined, { conferir: true }),
    v('Caoa Chery', 'Arrizo 5 / Arrizo 6', '2018–', '5x108', undefined, { conferir: true }),
    v('Jetour', 'Dashing / T2', '2025–', '5x114,3', undefined, { conferir: true }),
];
