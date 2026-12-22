# Règles métier du planning

Règles fixées par l'administrateur du service. Le code correspondant est indiqué entre parenthèses.

## Postes et heures (`01-config.js`, `04-regles.js`)

| Poste | Heures | Remarques |
| --- | --- | --- |
| Bloc (BLOC) | 11 h, 7 h 30 – 18 h 30 | Réparti automatiquement. |
| Consultation (CS) | 8 h, 8 h 30 – 16 h 30 | Répartie automatiquement, du mardi au jeudi par défaut ; jours supplémentaires ouvrables par l'administrateur. |
| Consultation demi-journée (CS½) | 4 h | Posée par l'administrateur seulement ; cumulable avec une autre activité de journée (comptée pour moitié) et une garde. |
| SSPI | 10 h, 8 h 30 – 18 h 30 | Saisie par le praticien ; compte comme une journée de bloc. |
| DIVLD | 11 h | Saisie par le praticien ; compte comme une journée de bloc. |
| TNC (temps non clinique) | 8 h | Saisi par le praticien. |
| Gardes maternité (GM) et bloc des urgences (GU) | 24 h le week-end et les fériés ; de nuit en semaine (14 h) | Une garde de nuit en semaine suit une journée de bloc ou de consultation (alerte sinon). Le lendemain est un repos de garde (RQ), posé automatiquement. |
| Réunion (RÉU) | — | Cumulable avec tout ; nom et horaires dans la note de la case. |
| OFF, RQ, RH (repos hebdomadaire), récup | 0 h | Repos : ne réduisent pas le repère hebdomadaire. OFF possible une fois le temps de la semaine fait (alerte sinon). |
| Congés (CA), CET, JF (férié récupéré), formation, FU | 0 h | Absences : réduisent le repère d'1/5 par jour ouvré, ne créent aucune dette. |
| Indisponible (IND) | 0 h | Signale qu'on ne peut pas être placé ce jour-là. |

Week-ends et jours fériés : pas de journée de travail, seulement gardes, absences, réunions.

## Temps de travail (`weekH`, `wkPct`)

- Repère hebdomadaire : 42 h × quotité (100 %, 90 %…), du lundi au dimanche. C'est un **plancher**
  (jamais moins, plus possible) ; une alerte orange signale un dépassement ou un manque, sans bloquer.
- Temps partiel une semaine sur deux : semaine de présence = 2 × quotité (plafonné à 100 %), l'autre = le reste.
- Pas de report d'heures d'une semaine sur l'autre.

## Répartition automatique (`09-repartition.js`)

Lancée par l'administrateur seulement, pour la période affichée :

1. garantir le temps minimum hebdomadaire de chaque titulaire (quotité, congés déduits), en ajoutant
   des jours de bloc au-delà des besoins si nécessaire ;
2. ajouter des heures aux titulaires volontaires (préférence « heures en plus ») ;
3. laisser le reste à pourvoir : le secrétariat y place les intérimaires (jamais placés par le tirage).

Le tirage est aléatoire mais équilibre les jours de présence entre collègues, au prorata de la
quotité, sur 3 mois glissants (colonne « Écart 3 mois » des compteurs). Intérimaires et internes
sont hors tirage et hors équilibre. Le réglage « Début de la répartition » exclut les mois antérieurs.

## Circuit mensuel (`12-circuit.js`)

1. Les praticiens saisissent leurs gardes, SSPI, DIVLD, absences… avant la date limite (rappels).
2. L'administrateur répartit, puis complète à la main.
3. Il transmet au secrétariat, qui place les intérimaires.
4. Il publie le planning **définitif** (badge vert ; reste modifiable en cas d'imprévu).

## Changements en cours de mois

- Échange entre collègues : l'accord des deux suffit, tout est tracé, l'administrateur peut annuler.
- Proposition du secrétariat : appliquée seulement quand le médecin l'accepte.
- Fermeture de salle ou de bloc : institutionnelle (conseil de bloc) par le secrétariat ; faute de
  personnel, proposée par le référent et validée par le chef de service.

## Réunions : alertes et rappels (`23-reunions.js`, migration 15)

- Alerte à l'intéressé quand **quelqu'un d'autre** ajoute, modifie ou annule une de ses réunions,
  envoyée 2 à 7 minutes après la dernière saisie (nom et horaires saisis à la suite = une seule alerte).
- Rappels pour toutes les réunions, y compris celles saisies par l'intéressé : la veille à 18 h, puis 1 h
  avant le début ; sans horaire saisi, le matin même à 7 h.
- Tout est réglable par l'administrateur (`S.reu`) ; chacun peut changer ses propres rappels (`U.reu`).
- Le réglage « Début de la répartition » ne s'applique pas aux réunions. Ligne « Interne » exclue.
