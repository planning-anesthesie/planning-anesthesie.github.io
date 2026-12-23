# Base de données (Supabase)

Projet Supabase hébergé dans l'UE. L'appli s'y connecte avec la clé **publishable** (publique) :
toute la sécurité repose sur les règles RLS (Row Level Security) et sur des fonctions SQL
`security definer` qui vérifient le rôle de l'appelant.

## Rôles (table `profiles`, colonne `role`)

| Rôle | Droits |
| --- | --- |
| `admin` (administrateur / référent planning) | Tout : équipe, postes, quotités, comptes, répartition, fermetures, circuit mensuel. |
| `member` (médecin) | Lit tout le planning ; écrit seulement **sa** ligne (`profiles.doc_id`) et jamais les postes répartis automatiquement (bloc, consultation). |
| `secretary` (secrétariat) | Lit tout ; écrit les lignes d'intérimaires ; propose des modifications aux médecins ; place les fermetures institutionnelles. |
| `chief` (chef de service) | Lit tout ; envoie des alertes au référent ; valide ou refuse les fermetures proposées faute de personnel ; chat. |

Un compte n'a accès à rien tant que l'administrateur ne l'a pas activé (`profiles.active`).

## Tables

| Table | Contenu |
| --- | --- |
| `profiles` | Un profil par compte : rôle, activation, ligne du planning liée (`doc_id`), préférences (`prefs`). |
| `service_state` | Une seule ligne (`id = 1`) : configuration du service en JSON (équipe, postes, salles, fermetures, circuit…). |
| `assignments` | Le planning : une ligne par jour et par intervenant (`day`, `doc_id`, `post_id`, `note`). |
| `assignment_log` | Historique de toutes les modifications de cases (lecture seule, rempli par trigger). |
| `swaps`, `swap_events` | Échanges entre collègues et leur historique (ajout seulement). |
| `change_requests` | Propositions du secrétariat, avec la discussion (`msgs`). |
| `alerts` | Alertes du chef de service au référent. |
| `chat` | Messages du chat d'équipe (pièces jointes dans le stockage privé `chat`). |
| `presence` | Dernière activité de chaque compte (pour ne pas notifier un appareil en cours d'utilisation). |
| `push_subs`, `push_cfg` | Abonnements aux notifications et clés VAPID (lues seulement par la fonction « rappels »). |
| `meeting_alerts`, `meeting_sent` | Réunions : changements à annoncer (remplie par trigger) et rappels déjà envoyés. |
| `intern_link` | Jeton secret du lien des internes. |

## Fonctions SQL principales (appelées par `sb.rpc(...)`)

- Contrôle d'accès : `is_admin`, `is_member`, `is_secretary`, `is_chief`, `is_interim`, `my_doc`.
- Garde-fous : triggers `guard_profile` (un non-admin ne change ni rôle ni activation),
  `guard_assignment` + `auto_parts` (qui peut écrire quelle case), `log_assignment` (historique).
- Échanges : `propose_swap`, `respond_swap`, `cancel_swap` (+ fonctions internes `swap_*`).
- Propositions du secrétariat : `propose_change`, `respond_change`, `cancel_change`, `comment_change`.
- Fermetures : `set_closure` (secrétariat), `decide_closure` (chef de service), `set_bloc_note`.
- Alertes : `create_alert`, `set_alert_done`, `delete_alert`.
- Réunions : trigger `log_meeting` (changements faits par un autre que l'intéressé), `meeting_due` (alertes et rappels à envoyer maintenant ; réservée à la fonction « rappels »).
- Chat : `edit_chat`, `chat_name`.
- Lien des internes : `rotate_intern_link`, `get_intern_link` (administrateur), `intern_view(jeton)` (anonyme, renvoie seulement les jours de la ligne Interne et les présents).

Le détail est dans les scripts SQL, commentés.

## Scripts SQL

- `supabase/schema-initial.sql` : installation initiale (tables, droits, historique, rôle secrétaire).
- `supabase/migrations/NN_date-objet.sql` : évolutions, **dans l'ordre des numéros**. Chaque script
  peut être relancé sans risque (`if not exists`, `create or replace`).
- `supabase/migrations/archives/` : anciennes versions remplacées par `01_…-echanges-tout.sql`,
  gardées pour l'historique ; ne pas les exécuter.

Une base vierge se reconstruit avec `schema-initial.sql` puis les migrations 01 à 15 : c'est vérifié
par `tests/base-vierge.sh` sur un PostgreSQL local.

### Ajouter une évolution de la base

1. Écrire `supabase/migrations/16_AAAA-MM-JJ-objet.sql`, relançable sans risque, avec les `grant`
   nécessaires (les nouveaux projets Supabase exigent des `grant` explicites, y compris pour `service_role`).
2. Le tester avec `tests/base-vierge.sh`.
3. L'exécuter dans Supabase : **SQL Editor › New query**, coller, **Run**.
4. Si l'appli doit fonctionner avant que le script soit passé, prévoir l'absence de la colonne ou de
   la fonction (l'appli le fait déjà pour `assignments.note` et pour les alertes).

## Fonction « rappels » (notifications push)

`supabase/functions/rappels/index.ts`, fonction Edge Supabase (Deno), **Verify JWT désactivé**
(elle vérifie elle-même le jeton de l'appelant). Elle envoie les notifications Web Push :

- appelée par l'appli (`fnCall(action, …)`) : test, rappel immédiat, planning transmis ou définitif,
  proposition du secrétariat, discussion, chat, alerte du chef, fermeture, échange ;
- appelée chaque jour à 17 h UTC par `pg_cron` (migration 02) : rappels de saisie J-7, J-3, J-1, J, J+1, J+3 ;
- appelée toutes les 5 minutes par `pg_cron` (migration 15, action `reu`) : alertes et rappels de réunion.

Les clés VAPID sont créées par la fonction au premier appel et gardées dans `push_cfg`.

Déploiement : Supabase › **Edge Functions** › `rappels` › coller le contenu du fichier › **Deploy**.
