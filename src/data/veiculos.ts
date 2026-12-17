/**
 * Consulta de furação e cubo por carro (aba Carros do Estoque).
 * Lista inicial com os carros mais comuns; "conferir" marca dados que ainda precisam ser checados.
 * Para corrigir ou incluir: edite as linhas abaixo (furação como '4x100' ou '5x114,3'; cubo em mm;
 * ET e aro original de fábrica, que variam por versão: preenchidos só onde há segurança).
 */
export type Veiculo = {
    marca: string;
    modelo: string;
    anos?: string;
    furacao: string;
    cubo?: number;
    et?: string;      // ET original de fábrica (varia por versão)
    aro?: string;     // aro original, ex.: '14–15'
    obs?: string;
    conferir?: boolean;
};

const v = (marca: string, modelo: string, anos: string, furacao: string, cubo?: number, extra: Partial<Veiculo> = {}): Veiculo =>
    ({ marca, modelo, anos, furacao, cubo, ...extra });

export const VEICULOS: Veiculo[] = [
    // Chevrolet
    v('Chevrolet', 'Onix', '2012–2019', '4x100', 56.6, { aro: '14–15' }),
    v('Chevrolet', 'Onix / Onix Plus', '2020–', '4x100', 56.6, { aro: '15–16' }),
    v('Chevrolet', 'Prisma', '2013–2019', '4x100', 56.6, { aro: '14–15' }),
    v('Chevrolet', 'Celta', '2000–2015', '4x100', 56.6, { aro: '13–14' }),
    v('Chevrolet', 'Corsa / Classic', '1994–2016', '4x100', 56.6, { aro: '13–14' }),
    v('Chevrolet', 'Agile', '2009–2014', '4x100', 56.6, { aro: '14–15' }),
    v('Chevrolet', 'Cobalt', '2011–2019', '4x100', 56.6, { aro: '15–16' }),
    v('Chevrolet', 'Spin', '2012–', '4x100', 56.6, { aro: '15' }),
    v('Chevrolet', 'Montana', '2010–2021', '4x100', 56.6, { aro: '14–15' }),
    v('Chevrolet', 'Astra', '1998–2011', '4x100', 56.6, { aro: '14–16' }),
    v('Chevrolet', 'Cruze', '2011–', '5x105', 56.6, { aro: '16–18' }),
    v('Chevrolet', 'Tracker', '2013–2019', '5x105', 56.6, { aro: '16' }),
    v('Chevrolet', 'Tracker', '2020–', '5x105', 56.6, { aro: '16–17', conferir: true }),
    v('Chevrolet', 'Montana (nova)', '2023–', '5x105', 56.6, { aro: '15–17', conferir: true }),
    v('Chevrolet', 'S10 / Trailblazer', '2012–', '6x139,7', undefined, { aro: '16–18', conferir: true }),

    // Volkswagen
    v('Volkswagen', 'Gol / Voyage / Parati', '1994–2013', '4x100', 57.1, { aro: '13–14' }),
    v('Volkswagen', 'Gol / Voyage', '2008–2023', '4x100', 57.1, { aro: '14–15' }),
    v('Volkswagen', 'Saveiro', '1998–', '4x100', 57.1, { aro: '14–15' }),
    v('Volkswagen', 'Fox / CrossFox / SpaceFox', '2003–2021', '4x100', 57.1, { aro: '14–15' }),
    v('Volkswagen', 'Up!', '2014–2021', '4x100', 57.1, { aro: '14–15' }),
    v('Volkswagen', 'Polo / Polo Sedan', '2002–2014', '4x100', 57.1, { aro: '14–15', conferir: true }),
    v('Volkswagen', 'Polo / Virtus', '2017–', '5x100', 57.1, { aro: '15–17' }),
    v('Volkswagen', 'T-Cross', '2019–', '5x100', 57.1, { aro: '16–17' }),
    v('Volkswagen', 'Nivus', '2020–', '5x100', 57.1, { aro: '16–17' }),
    v('Volkswagen', 'Golf (IV)', '1999–2013', '5x100', 57.1, { aro: '14–16', obs: 'Algumas versões 1.6 têm 4x100', conferir: true }),
    v('Volkswagen', 'Golf (VII) / GTI', '2013–2019', '5x112', 57.1, { aro: '16–18', et: '46–49' }),
    v('Volkswagen', 'Jetta', '2011–', '5x112', 57.1, { aro: '16–18', et: '45' }),
    v('Volkswagen', 'Tiguan / Taos', '2009–', '5x112', 57.1, { aro: '17–19' }),
    v('Volkswagen', 'Amarok', '2010–', '5x120', 65.1, { aro: '16–20', et: '50' }),
    v('Volkswagen', 'Fusca', '1959–1996', '4x130', 78.6, { aro: '15', conferir: true }),

    // Fiat
    v('Fiat', 'Uno / Mille', '1984–2021', '4x98', 58.1, { aro: '13–14' }),
    v('Fiat', 'Palio / Siena / Weekend', '1996–2018', '4x98', 58.1, { aro: '13–15' }),
    v('Fiat', 'Grand Siena', '2012–2021', '4x98', 58.1, { aro: '14–15' }),
    v('Fiat', 'Strada', '1998–2020', '4x98', 58.1, { aro: '14–15' }),
    v('Fiat', 'Strada (nova)', '2020–', '4x98', 58.1, { aro: '14–15' }),
    v('Fiat', 'Idea / Punto / Linea', '2005–2017', '4x98', 58.1, { aro: '14–16' }),
    v('Fiat', 'Doblò', '2001–2021', '4x98', 58.1, { aro: '15', conferir: true }),
    v('Fiat', 'Mobi', '2016–', '4x98', 58.1, { aro: '14' }),
    v('Fiat', 'Argo / Cronos', '2017–', '4x98', 58.1, { aro: '14–15' }),
    v('Fiat', 'Pulse / Fastback', '2021–', '4x98', 58.1, { aro: '15–17', conferir: true }),
    v('Fiat', 'Toro', '2016–', '5x110', 65.1, { aro: '16–18', et: '40' }),
    v('Fiat', 'Fiorino', '1988–', '4x98', 58.1, { aro: '14' }),

    // Ford
    v('Ford', 'Ka', '1997–2021', '4x108', 63.4, { aro: '14–15' }),
    v('Ford', 'Fiesta', '1996–2019', '4x108', 63.4, { aro: '14–16' }),
    v('Ford', 'EcoSport', '2003–2022', '4x108', 63.4, { aro: '15–16' }),
    v('Ford', 'Escort', '1983–2003', '4x108', 63.4, { aro: '13–14' }),
    v('Ford', 'Focus', '2000–2008', '4x108', 63.4, { aro: '14–16' }),
    v('Ford', 'Focus', '2009–2019', '5x108', 63.4, { aro: '16–17' }),
    v('Ford', 'Fusion', '2006–2020', '5x108', 63.4, { aro: '16–18', conferir: true }),
    v('Ford', 'Ranger', '2012–', '6x139,7', 93.1, { aro: '16–18', et: '55' }),

    // Hyundai e Kia
    v('Hyundai', 'HB20 / HB20S / HB20X', '2012–', '4x100', 54.1, { aro: '14–15' }),
    v('Hyundai', 'Creta', '2017–', '5x114,3', 67.1, { aro: '16–17' }),
    v('Hyundai', 'i30', '2009–2018', '5x114,3', 67.1, { aro: '16–17' }),
    v('Hyundai', 'ix35 / Tucson', '2005–', '5x114,3', 67.1, { aro: '16–18' }),
    v('Kia', 'Picanto', '2004–', '4x100', 54.1, { aro: '14' }),
    v('Kia', 'Cerato', '2009–', '5x114,3', 67.1, { aro: '16–17' }),
    v('Kia', 'Sportage', '2005–', '5x114,3', 67.1, { aro: '16–18' }),

    // Toyota
    v('Toyota', 'Etios', '2012–2021', '4x100', 54.1, { aro: '14–15' }),
    v('Toyota', 'Yaris', '2018–', '4x100', 54.1, { aro: '15–16' }),
    v('Toyota', 'Corolla', '1998–2002', '4x100', 54.1, { aro: '14–15' }),
    v('Toyota', 'Corolla', '2003–', '5x114,3', 60.1, { aro: '15–17', et: '45' }),
    v('Toyota', 'Corolla Cross', '2021–', '5x114,3', 60.1, { aro: '17–18' }),
    v('Toyota', 'RAV4', '2006–', '5x114,3', 60.1, { aro: '17–18' }),
    v('Toyota', 'Hilux / SW4', '2005–', '6x139,7', 106.1, { aro: '15–18', et: '30' }),

    // Honda
    v('Honda', 'Fit', '2003–2021', '4x100', 56.1, { aro: '14–16' }),
    v('Honda', 'City', '2009–', '4x100', 56.1, { aro: '15–16' }),
    v('Honda', 'WR-V', '2017–2022', '4x100', 56.1, { aro: '16' }),
    v('Honda', 'Civic', '1996–2006', '4x100', 56.1, { aro: '14–15' }),
    v('Honda', 'Civic', '2006–', '5x114,3', 64.1, { aro: '16–17', et: '45' }),
    v('Honda', 'HR-V', '2015–', '5x114,3', 64.1, { aro: '16–17', et: '55' }),
    v('Honda', 'CR-V', '2007–', '5x114,3', 64.1, { aro: '17–18' }),

    // Nissan
    v('Nissan', 'March', '2011–2020', '4x100', 60.1, { aro: '14–15' }),
    v('Nissan', 'Versa', '2011–', '4x100', 60.1, { aro: '15–16' }),
    v('Nissan', 'Livina', '2009–2014', '4x100', 60.1, { aro: '15–16' }),
    v('Nissan', 'Kicks', '2016–', '4x100', 60.1, { aro: '16–17', conferir: true }),
    v('Nissan', 'Sentra', '2007–', '5x114,3', 66.1, { aro: '16–17' }),
    v('Nissan', 'Frontier', '2017–', '6x114,3', 66.1, { aro: '16–18' }),

    // Renault
    v('Renault', 'Clio', '1999–2016', '4x100', 60.1, { aro: '13–14' }),
    v('Renault', 'Sandero / Logan', '2007–', '4x100', 60.1, { aro: '15–16' }),
    v('Renault', 'Duster', '2011–', '4x100', 60.1, { aro: '16', obs: 'Versões 4x4 podem ter 5x114,3', conferir: true }),
    v('Renault', 'Oroch', '2015–', '4x100', 60.1, { aro: '16', conferir: true }),

    // Peugeot e Citroën
    v('Peugeot', '206 / 207', '1999–2015', '4x108', 65.1, { aro: '14–15' }),
    v('Peugeot', '208 / 2008', '2013–', '4x108', 65.1, { aro: '15–17' }),
    v('Peugeot', '308 / 408', '2011–2020', '4x108', 65.1, { aro: '16–17' }),
    v('Citroën', 'C3 / C3 Aircross', '2003–', '4x108', 65.1, { aro: '15–16' }),
    v('Citroën', 'C4 Cactus', '2018–', '4x108', 65.1, { aro: '16–17' }),
    v('Citroën', 'C4 / C4 Lounge', '2007–2020', '4x108', 65.1, { aro: '16–17' }),

    // Jeep e Mitsubishi
    v('Jeep', 'Renegade', '2015–', '5x110', 65.1, { aro: '16–18', et: '40' }),
    v('Jeep', 'Compass', '2016–', '5x110', 65.1, { aro: '17–19', et: '40' }),
    v('Jeep', 'Commander', '2021–', '5x110', 65.1, { aro: '18–19' }),
    v('Jeep', 'Wrangler', '2007–', '5x127', 71.5, { aro: '17–18' }),
    v('Mitsubishi', 'L200 Triton', '2007–', '6x139,7', 67.1, { aro: '16–17' }),
    v('Mitsubishi', 'ASX / Outlander', '2010–', '5x114,3', 67.1, { aro: '17–18' }),

    // Antigos (dados a conferir)
    v('Chevrolet', 'Opala / Caravan', '1969–1992', '5x114,3', undefined, { aro: '14', conferir: true }),
    v('Chevrolet', 'Chevette / Marajó', '1973–1993', '4x100', undefined, { aro: '13', conferir: true }),
    v('Chevrolet', 'Monza / Kadett / Ipanema', '1982–1998', '4x100', 56.6, { aro: '13–14', conferir: true }),
    v('Chevrolet', 'C10 / C20 / D20 / Veraneio', '1964–1996', '6x139,7', undefined, { aro: '15–16', conferir: true }),
    v('Ford', 'Maverick', '1973–1979', '5x114,3', undefined, { aro: '14', conferir: true }),
    v('Dodge', 'Dart / Charger / Magnum', '1969–1981', '5x114,3', undefined, { aro: '14', conferir: true }),
    v('Volkswagen', 'Brasília / Variant / TL / SP2', '1969–1982', '4x130', undefined, { aro: '14', conferir: true }),
    v('Volkswagen', 'Kombi', '1976–2013', '5x112', undefined, { aro: '14', conferir: true }),
    v('Volkswagen', 'Santana / Quantum / Passat (antigo)', '1974–2006', '4x100', 57.1, { aro: '13–14', conferir: true }),
    v('Fiat', '147 / Spazio / Oggi / Panorama', '1976–1987', '4x98', undefined, { aro: '13', conferir: true }),

    // Chineses (dados a conferir)
    v('BYD', 'Dolphin', '2023–', '5x114,3', undefined, { aro: '16', conferir: true }),
    v('BYD', 'Dolphin Mini', '2024–', '4x100', undefined, { aro: '16', conferir: true }),
    v('BYD', 'Seal', '2023–', '5x114,3', undefined, { aro: '18–19', conferir: true }),
    v('BYD', 'Yuan Plus / Song Plus / Song Pro', '2022–', '5x114,3', undefined, { aro: '18–19', conferir: true }),
    v('BYD', 'King', '2024–', '5x114,3', undefined, { aro: '17', conferir: true }),
    v('BYD', 'Shark', '2025–', '6x139,7', undefined, { aro: '18', conferir: true }),
    v('GWM', 'Haval H6', '2023–', '5x114,3', undefined, { aro: '19', conferir: true }),
    v('GWM', 'Haval Jolion', '2024–', '5x114,3', undefined, { aro: '17–18', conferir: true }),
    v('GWM', 'Poer / Tank 300', '2024–', '6x139,7', undefined, { aro: '18', conferir: true }),
    v('Caoa Chery', 'Tiggo 2 / Tiggo 3X', '2017–', '4x100', undefined, { aro: '16', conferir: true }),
    v('Caoa Chery', 'Tiggo 5X / Tiggo 7 / Tiggo 8', '2019–', '5x108', undefined, { aro: '17–18', conferir: true }),
    v('Caoa Chery', 'Arrizo 5 / Arrizo 6', '2018–', '5x108', undefined, { aro: '17', conferir: true }),
    v('Jetour', 'Dashing / T2', '2025–', '5x114,3', undefined, { aro: '18', conferir: true }),
];
