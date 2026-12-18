/*
 * 01-config.js — Configuration et catalogue des postes.
 *  - CFG : adresse du projet Supabase et clé publique. Laissée vide ici : outils/build.py la remplit
 *    à partir de config.json. Vide = mode local (un seul appareil, données dans localStorage).
 *  - KEY : préfixe des clés localStorage de l'appareil.
 *  - CATS : catégories de postes (travail, garde, astreinte, repos, absence, indispo, autre).
 *  - DEF_POSTS : postes par défaut. Champs d'un poste :
 *      id (identifiant stable), code (affiché dans la grille), label, color,
 *      cat (catégorie, voir CATS), h (heures comptées), hn (heures d'une garde de nuit en semaine),
 *      t (horaires affichés), nw / ne (besoin en médecins en semaine / week-end et férié),
 *      auto (poste réparti par le tirage ; sinon saisi par le praticien), days (jours d'ouverture).
 *  - DEF_ROOMS : salles du bloc par défaut.
 *  - Outils de dates : un jour est une chaîne « AAAA-MM-JJ » (appelée k dans tout le code).
 *    D(k) → Date à midi, addD(k, n) → k décalé de n jours, ymd(date) → k, TK = aujourd'hui.
 */
// Connexion Supabase : laisser vide pour un usage local sur un seul appareil.
const CFG = { url: '', key: '' };
const KEY = 'planning-service-v1';
const CATS = {
  travail: 'Travail',
  garde: 'Garde',
  astreinte: 'Astreinte',
  repos: 'Repos',
  absence: 'Absence',
  indispo: 'Indisponibilité',
  autre: 'Autre (cumulable)'
};
const DEF_POSTS = [
  { id: 'b1', code: 'BLOC', label: 'Bloc opératoire', color: '#1f5f7a', cat: 'travail', h: 11, nw: 1, ne: 0 },
  {
    id: 'sspi',
    code: 'SSPI',
    label: 'SSPI',
    color: '#0f7a6c',
    cat: 'travail',
    h: 10,
    t: '8:30–18:30',
    nw: 0,
    ne: 0,
    auto: false
  },
  { id: 'cs', code: 'CS', label: 'Consultation', color: '#6c63b5', cat: 'travail', h: 8, nw: 1, ne: 0 },
  {
    id: 'cs2',
    code: 'CS½',
    label: 'Consultation demi-journée',
    color: '#9b8fd9',
    cat: 'travail',
    h: 4,
    t: '8:30–12:30',
    nw: 0,
    ne: 0,
    auto: true
  },
  {
    id: 'divld',
    code: 'DIV',
    label: 'DIVLD (dispositifs implantables longue durée)',
    color: '#b0729a',
    cat: 'travail',
    h: 11,
    nw: 0,
    ne: 0
  },
  {
    id: 'gm',
    code: 'GM',
    label: 'Garde maternité',
    color: '#c92f2f',
    cat: 'garde',
    h: 24,
    hn: 14,
    nw: 1,
    ne: 1
  },
  {
    id: 'gu',
    code: 'GU',
    label: 'Garde bloc des urgences',
    color: '#8e2f5e',
    cat: 'garde',
    h: 24,
    hn: 14,
    nw: 1,
    ne: 1
  },
  { id: 'rs', code: 'RQ', label: 'Repos de garde (RQ)', color: '#f2b8b5', cat: 'repos', h: 0, nw: 0, ne: 0 },
  {
    id: 'tnc',
    code: 'TNC',
    label: 'Temps non clinique',
    color: '#7a8f3a',
    cat: 'travail',
    h: 8,
    nw: 0,
    ne: 0,
    auto: false
  },
  {
    id: 'ind',
    code: 'IND',
    label: 'Indisponible',
    color: '#7c8798',
    cat: 'indispo',
    h: 0,
    nw: 0,
    ne: 0,
    auto: false
  },
  {
    id: 'reu',
    code: 'RÉU',
    label: 'Réunion',
    color: '#5b6f78',
    cat: 'autre',
    h: 0,
    nw: 0,
    ne: 0,
    auto: false
  },
  {
    id: 'off',
    code: 'OFF',
    label: 'Plage OFF',
    color: '#c9d3d8',
    cat: 'repos',
    h: 0,
    nw: 0,
    ne: 0,
    auto: false
  },
  {
    id: 'rh',
    code: 'RH',
    label: 'Repos hebdomadaire',
    color: '#a7b8c9',
    cat: 'repos',
    h: 0,
    nw: 0,
    ne: 0,
    auto: false
  },
  { id: 'ast', code: 'AST', label: 'Astreinte', color: '#e39b2d', cat: 'astreinte', h: 0, nw: 0, ne: 0 },
  { id: 'ca', code: 'CA', label: 'Congés', color: '#3f9b6b', cat: 'absence', h: 0, nw: 0, ne: 0 },
  {
    id: 'cet',
    code: 'CET',
    label: 'Compte épargne-temps',
    color: '#2f8a8f',
    cat: 'absence',
    h: 0,
    nw: 0,
    ne: 0
  },
  {
    id: 'jf',
    code: 'JF',
    label: 'Jour férié récupéré',
    color: '#6b8e4e',
    cat: 'absence',
    h: 0,
    nw: 0,
    ne: 0
  },
  {
    id: 'fu',
    code: 'FU',
    label: 'Formation universitaire (internes)',
    color: '#b07cc6',
    cat: 'absence',
    h: 0,
    nw: 0,
    ne: 0
  },
  { id: 'for', code: 'FOR', label: 'Formation / DPC', color: '#9a8fd6', cat: 'absence', h: 7, nw: 0, ne: 0 },
  { id: 'rec', code: 'REC', label: 'Récup / RTT', color: '#a9cdb8', cat: 'repos', h: 0, nw: 0, ne: 0 }
];
const clone = o => JSON.parse(JSON.stringify(o));
const DEF_ROOMS = [
  { id: 'endo1', name: 'Endoscopie 1', on: true },
  { id: 'endo2', name: 'Endoscopie 2', on: false },
  { id: 'oph1', name: 'Ophtalmologie 1', on: false },
  { id: 'oph2', name: 'Ophtalmologie 2', on: false },
  { id: 'orpn', name: 'Orthopédie / pneumologie', on: false },
  { id: 's6', name: 'Salle à définir', on: false }
];
const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const D = k => new Date(k + 'T12:00');
const addD = (k, n) => {
  const d = D(k);
  d.setDate(d.getDate() + n);
  return ymd(d);
};
const now = new Date(),
  TK = ymd(now);
