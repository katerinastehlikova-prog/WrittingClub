// Poslední zveřejněný měsíc kalendáře výzev (YYYY-MM). Web ukazuje jen měsíce do tohoto včetně.
// Posouvá ho automaticky workflow .github/workflows/zverejneni-vyzev.yml 1. dne v měsíci po půlnoci (commit → nový build).
// Zveřejnit dřív jde ručně: přepiš hodnotu (nebo spusť workflow ručně s měsícem).
export const ZVEREJNENO = '2026-12';
