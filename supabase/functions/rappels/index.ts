// Fonction Supabase « rappels » : notifications push de rappel de saisie du planning.
// - action "key"  : renvoie la clé publique (créée automatiquement au premier appel).
// - action "test" : envoie une notification de test à l'utilisateur connecté.
// - action "send" : (administrateur) envoie maintenant le rappel aux retardataires.
// - action "toSec": (administrateur) prévient le secrétariat que le planning du mois est transmis.
// - action "final": (administrateur) prévient tout le monde que le planning du mois est définitif.
// - action "chg"  : prévient le médecin d'une modification proposée par le secrétariat, ou la secrétaire de la réponse.
// - action "chgc" : prévient l'autre partie d'un message dans la discussion d'une proposition.
// - action "chat" : prévient toute l'équipe d'un nouveau message dans la discussion.
// - action "alert": alerte du chef de service au référent, ou réponse.
// - action "clz"  : fermeture faute de personnel proposée au chef de service, ou sa décision.
// - action "swap" : prévient le collègue d'une proposition d'échange, ou l'auteur de la réponse.
// - action "reu"  : (toutes les 5 minutes, pg_cron) alertes et rappels de réunion dus, donnés par meeting_due().
// - sans action   : passage quotidien automatique (au plus une fois par jour) : J-7, J-3, J-1, J, J+1, J+3.
import webpush from 'npm:web-push@3.6.7';
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
};
const json = (o: unknown, status = 200) =>
  new Response(JSON.stringify(o), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const MO = [
  'janvier',
  'février',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'août',
  'septembre',
  'octobre',
  'novembre',
  'décembre'
];
const ymLab = (ym: string) => {
  const [y, m] = ym.split('-').map(Number);
  return `${MO[m - 1]} ${y}`;
};
const dayLab = (k: string) =>
  new Date(k + 'T12:00:00Z').toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'Europe/Paris'
  });

// ----- Réunions : textes des alertes et des rappels -----
type Msg = { title: string; body: string; url?: string };
type Meet = { n?: string; t?: string } | null;
type Due = {
  user: string;
  kind: 'new' | 'changed' | 'cancelled' | 'soon' | 'today' | 'eve';
  day: string;
  before?: Meet;
  after?: Meet;
  by?: string;
  today?: boolean;
};
const meetWhen = (k: string, m?: Meet) => dayLab(k) + (m?.t ? `, ${m.t}` : '');
const meetName = (m?: Meet) => (m?.n ? `« ${m.n} »` : 'Réunion');
function meetMsgs(due: Due[]): [string, Msg][] {
  const out: [string, Msg][] = [],
    used = new Set<Due>();
  for (const x of due) {
    if (used.has(x)) continue;
    const url = `./#reunion-${x.day}`,
      by = x.by ? ` (par ${x.by})` : '';
    // annulée un jour et ajoutée un autre jour sous le même nom : réunion déplacée
    const y =
      (x.kind === 'new' || x.kind === 'cancelled') &&
      due.find(
        z =>
          !used.has(z) &&
          z.user === x.user &&
          z.kind === (x.kind === 'new' ? 'cancelled' : 'new') &&
          !!(x.after || x.before)?.n &&
          (z.after || z.before)?.n === (x.after || x.before)?.n
      );
    if (y) {
      used.add(y);
      const from = x.kind === 'new' ? y : x,
        to = x.kind === 'new' ? x : y;
      out.push([
        x.user,
        {
          title: 'Réunion déplacée',
          body: `${meetName(to.after)} : ${meetWhen(from.day, from.before)} → ${meetWhen(to.day, to.after)}${by}.`,
          url: `./#reunion-${to.day}`
        }
      ]);
    } else if (x.kind === 'new')
      out.push([
        x.user,
        { title: 'Nouvelle réunion', body: `${meetName(x.after)} : ${meetWhen(x.day, x.after)}${by}.`, url }
      ]);
    else if (x.kind === 'cancelled')
      out.push([
        x.user,
        { title: 'Réunion annulée', body: `${meetName(x.before)} : ${meetWhen(x.day, x.before)}${by}.`, url }
      ]);
    else if (x.kind === 'changed')
      out.push([
        x.user,
        {
          title: 'Réunion modifiée',
          body: `${meetName(x.after)} : ${meetWhen(x.day, x.after)}${by}. Avant : ${meetName(x.before)}, ${x.before?.t || 'sans horaire'}.`,
          url
        }
      ]);
    else {
      const d = x.kind === 'eve' || !x.today ? 'demain' : "aujourd'hui";
      out.push([
        x.user,
        {
          title: `Rappel : réunion ${d}`,
          body: `${meetName(x.after)} : ${meetWhen(x.day, x.after)}${x.after?.t ? '' : ' (horaire non précisé)'}.`,
          url
        }
      ]);
    }
  }
  return out;
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
      auth: { persistSession: false }
    });
    let { data: cfg } = await db.from('push_cfg').select('*').eq('id', 1).maybeSingle();
    if (!cfg || !cfg.public_key || !cfg.private_key) {
      const k = webpush.generateVAPIDKeys();
      const { error } = await db
        .from('push_cfg')
        .upsert({ id: 1, public_key: k.publicKey, private_key: k.privateKey });
      if (error)
        return json(
          { error: 'Table push_cfg absente : exécutez le SQL des notifications. ' + error.message },
          500
        );
      cfg = { id: 1, public_key: k.publicKey, private_key: k.privateKey, last_run: null };
    }
    const body = await req.json().catch(() => ({}));
    const action = String(body?.action || '');
    if (action === 'key') return json({ publicKey: cfg.public_key });

    let meet: [string, Msg][] | null = null;
    if (action === 'reu') {
      const { data, error } = await db.rpc('meeting_due');
      if (error) return json({ error: 'Rappels de réunion indisponibles : ' + error.message }, 500);
      meet = meetMsgs((data || []) as Due[]);
      if (!meet.length) return json({ users: 0, sent: 0 });
    }

    let force = false,
      onlyUser: string | null = null,
      swapMsg: { doc: string; title: string; body: string } | null = null;
    if (
      action === 'test' ||
      action === 'send' ||
      action === 'swap' ||
      action === 'toSec' ||
      action === 'chat' ||
      action === 'final' ||
      action === 'chg' ||
      action === 'chgc' ||
      action === 'alert' ||
      action === 'clz'
    ) {
      const jwt = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
      const { data: u } = await db.auth.getUser(jwt);
      if (!u?.user) return json({ error: 'Connexion requise' }, 401);
      const { data: pr } = await db.from('profiles').select('role,active').eq('id', u.user.id).single();
      if (!pr?.active) return json({ error: 'Compte non activé' }, 403);
      if (action === 'swap') {
        const { data: me } = await db.from('profiles').select('doc_id').eq('id', u.user.id).single();
        const { data: x } = await db
          .from('swaps')
          .select('*')
          .eq('id', Number(body?.id) || 0)
          .maybeSingle();
        if (!x || !me?.doc_id) return json({ error: 'Échange introuvable' }, 404);
        const { data: st } = await db.from('service_state').select('data').eq('id', 1).single();
        const nm = (d: string) =>
          ((st?.data?.docs || []) as { id: string; name: string }[]).find(y => y.id === d)?.name ||
          'Un collègue';
        const pl = (p: string) =>
          ((st?.data?.posts || []) as { id: string; label: string }[]).find(y => y.id === p)?.label || p;
        const dd = (k: string) =>
          new Date(k + 'T12:00:00Z').toLocaleDateString('fr-FR', {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
            timeZone: 'Europe/Paris'
          });
        const what =
          `${pl(x.post_a)} du ${dd(x.day_a)}` +
          (x.post_b ? ` contre ${pl(x.post_b)} du ${dd(x.day_b)}` : ' (cession)');
        if (x.status === 'proposed' && x.from_doc === me.doc_id)
          swapMsg = {
            doc: x.to_doc,
            title: "Proposition d'échange",
            body: `${nm(x.from_doc)} vous propose : ${what}. Touchez pour accepter ou refuser.`
          };
        else if ((x.status === 'applied' || x.status === 'refused') && x.to_doc === me.doc_id)
          swapMsg = {
            doc: x.from_doc,
            title: x.status === 'applied' ? 'Échange accepté' : 'Échange refusé',
            body:
              `${nm(x.to_doc)} a ${x.status === 'applied' ? 'accepté' : 'refusé'} : ${what}.` +
              (x.status === 'applied' ? ' Le planning est à jour.' : '')
          };
        else return json({ error: 'Rien à notifier' }, 400);
      } else if (action === 'toSec') {
        if (pr.role !== 'admin') return json({ error: "Réservé à l'administrateur" }, 403);
        const ym = String(body?.ym || ''),
          n = Number(body?.n) || 0;
        if (!/^\d{4}-\d{2}$/.test(ym)) return json({ error: 'Mois invalide' }, 400);
        const { data: secs } = await db
          .from('profiles')
          .select('id')
          .eq('role', 'secretary')
          .eq('active', true);
        swapMsg = {
          doc: '',
          title: `Planning de ${ymLab(ym)} transmis`,
          body: n
            ? `${n} poste${n > 1 ? 's' : ''} à pourvoir par intérim. Touchez pour ouvrir le planning.`
            : 'Tous les postes sont pourvus.'
        };
        (swapMsg as { ids?: string[] }).ids = (secs || []).map((x: { id: string }) => x.id);
      } else if (action === 'final') {
        if (pr.role !== 'admin') return json({ error: "Réservé à l'administrateur" }, 403);
        const ym = String(body?.ym || '');
        if (!/^\d{4}-\d{2}$/.test(ym)) return json({ error: 'Mois invalide' }, 400);
        const { data: all } = await db.from('profiles').select('id').eq('active', true).neq('id', u.user.id);
        swapMsg = {
          doc: '',
          title: 'Planning définitif disponible',
          body: `Le planning de ${ymLab(ym)} est définitif. Touchez pour le consulter.`
        };
        (swapMsg as { ids?: string[] }).ids = (all || []).map((x: { id: string }) => x.id);
      } else if (action === 'chg') {
        const { data: r } = await db
          .from('change_requests')
          .select('*')
          .eq('id', Number(body?.id) || 0)
          .maybeSingle();
        if (!r) return json({ error: 'Proposition introuvable' }, 404);
        const { data: st } = await db.from('service_state').select('data').eq('id', 1).single();
        const pl = (v: string | null) =>
          v
            ? v
                .split('+')
                .map(
                  p =>
                    ((st?.data?.posts || []) as { id: string; label: string }[]).find(y => y.id === p)
                      ?.label || p
                )
                .join(' + ')
            : 'rien';
        const what = `${dayLab(r.day)} : ${pl(r.old_post)} → ${pl(r.new_post)}`;
        if (r.status === 'proposed' && r.created_by === u.user.id) {
          const { data: tp } = await db
            .from('profiles')
            .select('id')
            .eq('doc_id', r.doc_id)
            .eq('active', true);
          swapMsg = {
            doc: '',
            title: 'Modification proposée par le secrétariat',
            body: `${r.by_name || 'Le secrétariat'} propose, ${what}.${r.note ? ' « ' + r.note + ' »' : ''} Touchez pour accepter ou refuser.`
          };
          (swapMsg as { ids?: string[]; url?: string }).ids = (tp || []).map((x: { id: string }) => x.id);
          (swapMsg as { ids?: string[]; url?: string }).url = './#modifs';
        } else if (['accepted', 'refused'].includes(r.status) && r.decided_by === u.user.id && r.created_by) {
          swapMsg = {
            doc: '',
            title: r.status === 'accepted' ? 'Modification acceptée' : 'Modification refusée',
            body: `${r.decided_name || 'Le médecin'} a ${r.status === 'accepted' ? 'accepté' : 'refusé'} : ${what}.`
          };
          (swapMsg as { ids?: string[] }).ids = [r.created_by];
        } else return json({ error: 'Rien à notifier' }, 400);
      } else if (action === 'chgc') {
        const { data: r } = await db
          .from('change_requests')
          .select('*')
          .eq('id', Number(body?.id) || 0)
          .maybeSingle();
        const ms = (r?.msgs || []) as { by: string; name?: string; at: string; t: string }[],
          m = ms[ms.length - 1];
        if (!r || !m || m.by !== u.user.id || Date.now() - Date.parse(m.at) > 5 * 60e3)
          return json({ error: 'Message introuvable' }, 404);
        const { data: tp } = await db.from('profiles').select('id').eq('doc_id', r.doc_id).eq('active', true);
        const ids = new Set<string>([
          ...(tp || []).map((x: { id: string }) => x.id),
          ...(r.created_by ? [r.created_by] : []),
          ...ms.map(x => x.by)
        ]);
        ids.delete(u.user.id);
        swapMsg = {
          doc: '',
          title: `Proposition du ${dayLab(r.day)} : nouveau message`,
          body: `${m.name || 'Un collègue'} : ${m.t}`
        };
        (swapMsg as { ids?: string[]; url?: string }).ids = [...ids];
        (swapMsg as { ids?: string[]; url?: string }).url = './#modifs';
      } else if (action === 'alert') {
        const { data: r } = await db
          .from('alerts')
          .select('*')
          .eq('id', Number(body?.id) || 0)
          .maybeSingle();
        if (!r) return json({ error: 'Alerte introuvable' }, 404);
        const txt = String(r.msg || ''),
          cut = txt.length > 140 ? txt.slice(0, 137) + '…' : txt,
          when = r.day ? ` (${dayLab(r.day)})` : '';
        if (r.status === 'open' && r.created_by === u.user.id) {
          const { data: adm } = await db.from('profiles').select('id').eq('role', 'admin').eq('active', true);
          swapMsg = {
            doc: '',
            title: `Alerte du chef de service${when}`,
            body: `${r.by_name || 'Le chef de service'} : ${cut}`
          };
          (swapMsg as { ids?: string[]; url?: string }).ids = (adm || [])
            .map((x: { id: string }) => x.id)
            .filter((x: string) => x !== u.user.id);
        } else if (r.status === 'done' && r.done_by === u.user.id && r.created_by) {
          swapMsg = {
            doc: '',
            title: 'Alerte traitée',
            body: `${r.done_name || 'Le référent'} a traité : ${cut}`
          };
          (swapMsg as { ids?: string[]; url?: string }).ids = [r.created_by];
        } else return json({ error: 'Rien à notifier' }, 400);
        (swapMsg as { ids?: string[]; url?: string }).url = './#alertes';
      } else if (action === 'clz') {
        // fermeture faute de personnel : proposée par le référent, validée ou refusée par le chef de service
        const ev = String(body?.ev || ''),
          day = String(body?.day || ''),
          r = String(body?.r || '');
        if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !r) return json({ error: 'Fermeture invalide' }, 400);
        const { data: st } = await db.from('service_state').select('data').eq('id', 1).single();
        const room =
          r === 'bloc'
            ? 'tout le bloc'
            : ((st?.data?.rooms || []) as { id: string; name: string }[]).find(x => x.id === r)?.name ||
              'une salle';
        const { data: me } = await db.from('profiles').select('display_name').eq('id', u.user.id).single();
        const who = me?.display_name || '';
        if (ev === 'prop' && pr.role === 'admin') {
          const { data: ch } = await db.from('profiles').select('id').eq('role', 'chief').eq('active', true);
          swapMsg = {
            doc: '',
            title: 'Fermeture à valider',
            body: `${who || 'Le référent'} propose de fermer ${room} le ${dayLab(day)} (faute de personnel). Touchez pour valider ou refuser.`
          };
          (swapMsg as { ids?: string[] }).ids = (ch || []).map((x: { id: string }) => x.id);
        } else if ((ev === 'ok' || ev === 'no') && pr.role === 'chief') {
          const { data: to } = await db
            .from('profiles')
            .select('id,role')
            .in('role', ev === 'ok' ? ['admin', 'secretary'] : ['admin'])
            .eq('active', true);
          swapMsg = {
            doc: '',
            title: ev === 'ok' ? 'Fermeture validée' : 'Fermeture refusée',
            body: `${who || 'Le chef de service'} a ${ev === 'ok' ? 'validé' : 'refusé'} la fermeture de ${room} le ${dayLab(day)}.`
          };
          (swapMsg as { ids?: string[] }).ids = (to || []).map((x: { id: string }) => x.id);
        } else return json({ error: 'Rien à notifier' }, 400);
        (swapMsg as { ids?: string[]; url?: string }).url = './#fermetures';
      } else if (action === 'chat') {
        const { data: m } = await db
          .from('chat')
          .select('*')
          .eq('id', Number(body?.id) || 0)
          .maybeSingle();
        if (!m || m.by_user !== u.user.id || Date.now() - Date.parse(m.at) > 5 * 60e3)
          return json({ error: 'Message introuvable' }, 404);
        const { data: all } = await db.from('profiles').select('id').eq('active', true).neq('id', u.user.id);
        const txt = String(m.body || '');
        swapMsg = {
          doc: '',
          title: 'Nouveau message dans le chat',
          body: `${m.by_name || 'Un collègue'} : ${txt.length > 140 ? txt.slice(0, 137) + '…' : txt}`
        };
        (swapMsg as { ids?: string[]; url?: string }).ids = (all || []).map((x: { id: string }) => x.id);
        (swapMsg as { ids?: string[]; url?: string }).url = './#chat';
      } else if (action === 'test' && Number(body?.delay) > 0) {
        // test « appli fermée » : la notification part après un délai, le temps de fermer l'appli
        const wait = Math.min(Number(body.delay), 40) * 1000,
          uid = u.user.id;
        const run = (async () => {
          await new Promise(r => setTimeout(r, wait));
          const { data: adm0 } = await db
            .from('profiles')
            .select('email')
            .eq('role', 'admin')
            .eq('active', true)
            .limit(1)
            .maybeSingle();
          webpush.setVapidDetails(
            'mailto:' + (adm0?.email || 'planning@example.com'),
            cfg!.public_key,
            cfg!.private_key
          );
          const { data: subs } = await db.from('push_subs').select('*').eq('user_id', uid);
          for (const s of subs || []) {
            try {
              const d = webpush.generateRequestDetails(
                { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
                JSON.stringify({
                  url: './',
                  title: 'Planning de service',
                  body: 'Test appli fermée : les notifications arrivent bien sur cet appareil.'
                }),
                { TTL: 3600, urgency: 'high' }
              );
              await fetch(d.endpoint, {
                method: d.method,
                headers: d.headers as Record<string, string>,
                body: d.body
              });
            } catch (_e) {
              /* rien */
            }
          }
        })();
        // deno-lint-ignore no-explicit-any
        const er = (globalThis as any).EdgeRuntime;
        if (er?.waitUntil) er.waitUntil(run);
        else await run;
        return json({ queued: true, delay: wait / 1000 });
      } else if (action === 'test') onlyUser = u.user.id;
      else if (pr.role !== 'admin') return json({ error: "Réservé à l'administrateur" }, 403);
      else force = true;
    }

    const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
    if (!force && !onlyUser && !swapMsg && !meet) {
      if (cfg.last_run === today) return json({ skipped: "Rappels déjà envoyés aujourd'hui" });
      await db.from('push_cfg').update({ last_run: today }).eq('id', 1);
    }

    const { data: adm } = await db
      .from('profiles')
      .select('email')
      .eq('role', 'admin')
      .eq('active', true)
      .limit(1)
      .maybeSingle();
    webpush.setVapidDetails(
      'mailto:' + (adm?.email || 'planning@example.com'),
      cfg.public_key,
      cfg.private_key
    );

    const msgs = new Map<string, Msg>();
    if (meet) {
      // rien à calculer : les messages de réunion sont déjà prêts
    } else if (swapMsg && (swapMsg as { ids?: string[] }).ids) {
      for (const id of (swapMsg as { ids?: string[] }).ids!)
        msgs.set(id, {
          title: swapMsg.title,
          body: swapMsg.body,
          url: (swapMsg as { url?: string }).url || './'
        });
    } else if (swapMsg) {
      const { data: tp } = await db
        .from('profiles')
        .select('id')
        .eq('doc_id', swapMsg.doc)
        .eq('active', true);
      for (const t of tp || [])
        msgs.set(t.id, { title: swapMsg.title, body: swapMsg.body, url: './#echanges' });
    } else if (onlyUser) {
      msgs.set(onlyUser, {
        title: 'Planning de service',
        body: 'Les notifications fonctionnent sur cet appareil.'
      });
    } else {
      const { data: st } = await db.from('service_state').select('data').eq('id', 1).single();
      const dl: Record<string, string> = st?.data?.dl || {};
      const docs = new Set(
        ((st?.data?.docs || []) as { id: string; tmp?: boolean }[]).filter(d => !d.tmp).map(d => d.id)
      );
      const { data: profs } = await db.from('profiles').select('id,doc_id,prefs,active,role');
      for (const [ym, due] of Object.entries(dl).sort()) {
        if (!/^\d{4}-\d{2}$/.test(ym) || !/^\d{4}-\d{2}-\d{2}$/.test(String(due))) continue;
        const days = Math.round((Date.parse(due + 'T12:00:00Z') - Date.parse(today + 'T12:00:00Z')) / 864e5);
        if (days < -7) continue;
        if (!force && ![7, 3, 1, 0, -1, -3].includes(days)) continue;
        const lab = ymLab(ym);
        const text =
          days > 1
            ? `Saisissez vos gardes, SSPI, DIVLD, indisponibilités et congés de ${lab} avant le ${dayLab(due)}.`
            : days === 1
              ? `Plus qu'un jour pour saisir votre planning de ${lab} (avant le ${dayLab(due)}).`
              : days === 0
                ? `Dernier jour pour saisir votre planning de ${lab}.`
                : `La date limite de saisie de ${lab} est passée : complétez votre planning dès que possible.`;
        for (const p of profs || []) {
          if (!p.active || !p.doc_id || p.role === 'secretary' || !docs.has(p.doc_id)) continue;
          if (p.prefs?.done?.[ym]) continue;
          if (!msgs.has(p.id))
            msgs.set(p.id, {
              title: `Planning de ${lab}`,
              body: text + " Appuyez sur « J'ai terminé » une fois fini."
            });
        }
      }
    }

    // alerte d'un événement : pas d'envoi à qui utilise l'appli en ce moment (actif depuis moins de 2 min, il la voit dans l'appli)
    let skipped = 0;
    if (swapMsg && msgs.size) {
      const { data: pres, error: pe } = await db
        .from('presence')
        .select('user_id,at')
        .in('user_id', [...msgs.keys()]);
      if (!pe)
        for (const p of pres || [])
          if (Date.now() - Date.parse(p.at) < 120e3) {
            msgs.delete(p.user_id);
            skipped++;
          }
    }
    let sent = 0,
      failed = 0,
      removed = 0;
    // réunions : plusieurs messages possibles pour une même personne
    const list: [string, Msg][] = meet || [...msgs];
    if (list.length) {
      const { data: subs } = await db
        .from('push_subs')
        .select('*')
        .in('user_id', [...new Set(list.map(x => x[0]))]);
      const jobs = (subs || []).flatMap(s => list.filter(x => x[0] === s.user_id).map(x => ({ s, m: x[1] })));
      for (const { s, m } of jobs) {
        try {
          const d = webpush.generateRequestDetails(
            { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
            JSON.stringify({ url: './', ...m }),
            { TTL: 86400, urgency: 'high' }
          );
          const r = await fetch(d.endpoint, {
            method: d.method,
            headers: d.headers as Record<string, string>,
            body: d.body
          });
          if (r.ok) sent++;
          else {
            failed++;
            if (r.status === 404 || r.status === 410) {
              await db.from('push_subs').delete().eq('id', s.id);
              removed++;
            }
          }
        } catch (_e) {
          failed++;
        }
      }
    }
    return json({
      users: new Set(list.map(x => x[0])).size + skipped,
      sent,
      failed,
      removed,
      active: skipped
    });
  } catch (e) {
    return json({ error: String((e as Error)?.message || e) }, 500);
  }
});
