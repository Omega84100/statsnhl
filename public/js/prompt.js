// "Analyse IA": Benjamin's analysis protocol, pre-filled with everything the site knows
// about the match, to paste into Claude (or any assistant with web search).

const p1 = (x) => (x == null ? '—' : (x * 100).toFixed(1).replace('.', ',') + ' %');
const n2 = (x) => (x == null ? '—' : Number(x).toFixed(2).replace('.', ','));
const pc = (x) => (x == null ? '—' : Math.round(x * 100) + ' %');
const mmss = (s) => (s ? `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}` : '—');

function goalieLine(t) {
  const g = t.starter;
  if (!g) return `- ${t.name} : gardien partant inconnu`;
  const backup = t.goalies?.find((x) => x.id !== g.id);
  const status = t.starterStatus === 'Confirmed' ? 'CONFIRMÉ partant (Daily Faceoff)' : t.starterStatus === 'Likely' ? 'probable selon Daily Faceoff (pas encore confirmé)' : t.starterStatus ? 'non confirmé (Daily Faceoff)' : t.linesSource === 'dailyfaceoff' ? 'n°1 du tableau de Daily Faceoff, partant de ce soir inconnu' : t.b2b ? 'probable (back-to-back : le backup peut jouer)' : 'probable (le plus utilisé cette saison)';
  return `- ${t.name} : ${g.name}, ${status}. SV% ${g.savePct != null ? g.savePct.toFixed(3).replace('0.', '.') : '—'}, GAA ${n2(g.gaa)}, ${g.starts} départs, ${g.wins}-${g.losses}-${g.otl}, note Stats NHL ${g.rating ?? '—'}/100.`
    + (backup ? ` Backup : ${backup.name} (SV% ${backup.savePct != null ? backup.savePct.toFixed(3).replace('0.', '.') : '—'}, GAA ${n2(backup.gaa)}, ${backup.starts} départs, note ${backup.rating ?? '—'}/100).` : '');
}

function teamLines(t) {
  const name = (p) => `${p.name} (${mmss(p.toi)})`;
  const out = [];
  t.lines?.lines?.slice(0, 2).forEach((l, i) => out.push(`  - Trio ${i + 1} : ${l.map(name).join(' – ')}`));
  t.lines?.pairs?.slice(0, 2).forEach((l, i) => out.push(`  - Paire ${i + 1} : ${l.map(name).join(' – ')}`));
  if (t.pp?.[0]?.length) out.push(`  - PP1 : ${t.pp[0].map((p) => p.name).join(', ')}`);
  if (t.injured?.length) out.push(`  - Blessés / absents (Daily Faceoff) : ${t.injured.join(', ')}`);
  return out.join('\n') || '  - (lignes non disponibles)';
}

export function analysisPrompt({ g, rr, pred, players, odds, profile, stake, when }) {
  const A = g.away, H = g.home, ts = rr?.teamSeasonStats, l10 = rr?.last10Record;
  const st = (t) => t.standing ? `${t.standing.record} (${t.standing.points} pts), 10 derniers ${t.standing.l10}${t.standing.streak ? ', série ' + t.standing.streak : ''}, ${n2(t.standing.gfpg)} buts marqués et ${n2(t.standing.gapg)} encaissés par match` : '—';
  const spec = (k, t) => ts ? `PP ${p1(ts[k].ppPctg)} (rang ${ts[k].ppPctgRank ?? '—'}), PK ${p1(ts[k].pkPctg)} (rang ${ts[k].pkPctgRank ?? '—'}), mises en jeu ${p1(ts[k].faceoffWinningPctg)}` : '—';
  const top = (t) => players.filter((p) => p.team === t.abbr).sort((a, b) => b.probs.point - a.probs.point).slice(0, 6).map((p) => {
    const o = odds?.[p.key] || {};
    const fr = (m) => (o[m] ? ` (cote FR est. ${n2(o[m])})` : '');
    return `  - ${p.name}${p.pp ? ' [' + p.pp + ']' : ''} : ${p.gp} m., ${p.goals} B, ${p.points} pts, ${p.shots} tirs, ${mmss(p.toi)} de glace. Modèle : 1+ point ${pc(p.probs.point)}${fr('point')}, buteur ${pc(p.probs.goal)}${fr('goal')}, 3+ tirs ${pc(p.probs.shots3)}${fr('shots3')}`;
  }).join('\n');
  const scr = (k) => (rr?.gameInfo?.[k]?.scratches || []).map((x) => `${x.firstName?.default || ''} ${x.lastName?.default || ''}`.trim()).join(', ');

  return `# RÔLE & OBJECTIF
Tu es un analyste quantitatif senior spécialisé en hockey sur glace (NHL) et en modélisation de paris sportifs (+EV / Value Betting).
Ta mission est de réaliser une analyse statistique, tactique et contextuelle ultra-complète du match NHL indiqué ci-dessous, afin d'identifier les meilleurs paris présentant une réelle **espérance mathématique positive (Value)** sur les marchés de **Betclic France** (hors paris spéciaux introuvables en France).

Ne te contente pas d'un simple pronostic de surface : chaque conclusion doit être justifiée par des données réelles, vérifiées en ligne au jour de l'analyse, avec une distinction claire entre les faits confirmés et les estimations.

---

# DONNÉES DU MATCH À ANALYSER
- **Match :** ${A.name} @ ${H.name}
- **Date et heure (CET / Heure française) :** ${when}
- **Mon approche / profil de risque :** ${profile}
- **Budget / unité de mise (optionnel) :** ${stake || 'non précisé'}

---

# DONNÉES DÉJÀ COLLECTÉES PAR MON SITE (Stats NHL, données officielles NHL + Daily Faceoff, à vérifier et compléter en ligne)
**Gardiens**
${goalieLine(A)}
${goalieLine(H)}

**Calendrier / fatigue**
- ${A.abbr} : ${A.b2b ? 'a joué hier soir (back-to-back)' : 'n’a pas joué hier'}
- ${H.abbr} : ${H.b2b ? 'a joué hier soir (back-to-back)' : 'n’a pas joué hier'}

**Classement et forme**
- ${A.abbr} : ${st(A)}${l10?.awayTeam?.record ? ` · 10 derniers (NHL) ${l10.awayTeam.record}` : ''}
- ${H.abbr} : ${st(H)}${l10?.homeTeam?.record ? ` · 10 derniers (NHL) ${l10.homeTeam.record}` : ''}

**Unités spéciales (saison)**
- ${A.abbr} : ${spec('awayTeam', A)}
- ${H.abbr} : ${spec('homeTeam', H)}

**Lignes projetées (${A.linesSource === 'dailyfaceoff' || H.linesSource === 'dailyfaceoff' ? 'Daily Faceoff' : 'estimées au temps de glace'})**
- ${A.abbr} :
${teamLines(A)}
- ${H.abbr} :
${teamLines(H)}
${scr('awayTeam') || scr('homeTeam') ? `- Joueurs retirés de l'alignement (NHL) : ${[scr('awayTeam'), scr('homeTeam')].filter(Boolean).join(' · ')}\n` : ''}
**Pronostic de mon modèle (Poisson, buts pour/contre + gardiens + glace + fatigue)**
- Victoire (prolongation incluse) : ${A.abbr} ${pc(pred.awayWin)} / ${H.abbr} ${pc(pred.homeWin)} · prolongation ${pc(pred.overtime)}
- Buts attendus : ${A.abbr} ${n2(pred.lamA)} – ${H.abbr} ${n2(pred.lamH)} · plus de 5,5 buts ${pc(pred.over55)} · les deux marquent ${pc(pred.btts)}
- Score le plus probable : ${A.abbr} ${pred.score.a} – ${pred.score.h} ${H.abbr}

**Joueurs clés et probabilités de mon modèle** (cotes FR estimées = cotes US moyennes − 15 % sur le gain, si disponibles)
- ${A.abbr} :
${top(A) || '  - —'}
- ${H.abbr} :
${top(H) || '  - —'}

Utilise ces données comme point de départ : vérifie-les, corrige-les si elles sont dépassées (surtout gardiens et blessures) et complète ce qui manque (GSAx, CF%, xGF%, HDCF%, PDO, cotes Betclic réelles).

---

# PROTOCOLE D'ANALYSE OBLIGATOIRE (NE SAUTE AUCUNE ÉTAPE)

## 1. DUEL DES GARDIENS (FACTEUR CRITIQUE #1)
Avant toute analyse offensive, examine les gardiens partants prévus pour ce match (statut : confirmé / probable / inconnu) via des sources comme Daily Faceoff ou équivalent :
- **Nom du gardien** de chaque équipe + statut (Titulaire #1 ou Backup).
- **Statistiques de saison** : SV% (pourcentage d'arrêts), GAA (moyenne de buts alloués).
- **Métrique avancée** : **GSAx** (Goals Saved Above Expected) sur la saison et à 5 contre 5.
- **Forme récente** : Performances sur les 5 à 10 derniers départs (gardien chaud vs gardien froid).
- **Avantage net** : Quelle équipe possède l'avantage devant le filet et de quelle ampleur ? Si le gardien n'est pas encore confirmé, précise l'impact exact qu'aurait la titularisation du backup.

## 2. CONTEXTE DU CALENDRIER, FATIGUE & LOGISTIQUE
- **Repos & enchaînement** : L'une des équipes est-elle en **Back-to-Back (B2B)** ? Combien de matchs joués sur les 7 et 10 derniers jours (3-en-4, 4-en-6) ?
- **Déplacements & fuseaux horaires** : Long road trip en cours ? Retour de road trip (match piège typique) ? Décalage horaire (Est vs Ouest) ?
- **Motivation & enjeu** : Course aux playoffs / division, match de rivalité, série de défaites à casser, équipe en mode tanking ou déjà qualifiée.

## 3. STATISTIQUES AVANCÉES (POSSESSION & RÉGRESSION)
Compare les deux équipes sur la **saison entière** ET sur les **10 derniers matchs** (tendance récente) à 5 contre 5 :
- **CF% (Corsi For %)** et **FF% (Fenwick For %)** : Contrôle du volume de tirs et de la possession.
- **xGF/60 vs xGA/60** (Expected Goals pour et contre par 60 minutes) et **xGF%** : Qualité des occasions créées et concédées.
- **HDCF% (High-Danger Chances For %)** : Domination dans l'enclave (zone dangereuse).
- **PDO (Shooting % + Save % à 5v5)** : Identifie une équipe sur-performante par chance (PDO > 102) prête à régresser, ou sous-performante malchanceuse (PDO < 98) prête à rebondir.
- **Différentiel Buts réels vs xG** : L'attaque sur-finit-elle ou sous-finit-elle ses occasions ?

## 4. UNITÉS SPÉCIALES & DISCIPLINE
- **Power Play (PP%)** de l'Équipe A vs **Penalty Kill (PK%)** de l'Équipe B (et inversement).
- **Discipline** : Nombre moyen de pénalités prises et subies par match. Un duel entre une équipe très indisciplinée et un Power Play d'élite fait basculer les Over/Under et les paris de buteurs/pointeurs.
- **Faceoffs (FO%)** : Taux de mise au jeu gagnées (crucial pour la possession en zone offensive sur Power Play et en fin de match).

## 5. EFFECTIF, BLESSURES, LIGNES & MATCHUPS
- **Absences confirmées / incertaines (GTD)** : Impact exact des joueurs absents sur le top 6 offensif, le top 4 défensif et le PP1.
- **Alignements (Line combos)** : Qui joue sur les deux premiers trios et sur la **1re unité de Power Play (PP1)** ?
- **Style de jeu & H2H** : Historique des 4 à 6 dernières confrontations (styles de jeu qui se neutralisent ou matchs très ouverts ?). Note le bilan Domicile / Extérieur des deux équipes.

## 6. ANALYSE DES COTES BETCLIC & CALCUL DE VALUE (EV)
Recherche les cotes **Betclic France** actuelles pour ce match (ou indique clairement si tu utilises une estimation de marché faute de cote en direct) sur les marchés suivants :
1. **Résultat du match (Temps réglementaire 1N2)**
2. **Vainqueur du match (Prolongations & tirs au but inclus / Moneyline)**
3. **Handicap / Puck Line (-1.5 / +1.5)**
4. **Total de buts (Plus/Moins 5.5 ou 6.5)** et total de buts par équipe
5. **Marchés Joueurs (Props)** : Buteur, 1+ point (but ou passe), Tirs cadrés (SOG) si disponible.

Pour chaque pari envisagé, applique la formule de **Value Bet** :
- \`Probabilité implicite Betclic = 1 / Cote\`
- \`Ta probabilité réelle estimée = [X %]\` (basée sur ton analyse)
- \`Edge = Ta probabilité - Probabilité implicite\`
- \`EV (Expected Value) = (Ta probabilité × Cote) - 1\`
*(Ne retiens que les paris avec un Edge / EV positif).*

---

# FORMAT DE RESTITUTION EXIGÉ

### A. Synthèse comparative (Tableau)
Un tableau clair face-à-face regroupant : Gardiens (SV% / GSAx), Bilan L10, Repos/B2B, xGF%, PDO, PP%, PK%, Buts marqués/encaissés par match.

### B. Diagnostic Flash (3 lignes max)
Qui domine tactiquement, quel est le facteur X du match (gardien, fatigue, PP1) et quel scénario de match tu anticipes (ex: match fermé défensif vs festival offensif).

### C. Sélection de paris Betclic (3 niveaux)
Présente au maximum **3 sélections** (si un marché n'offre aucune value, dis "NO BET" — ne force jamais un pari) :
1. **Pari Principal (Value / Confiance la plus élevée)** : Marché, sélection, cote Betclic, probabilité estimée, EV estimé, indice de confiance (/5), justification en 3 points clés.
2. **Pari Alternatif / Total ou Handicap** : Idem.
3. **Pari Joueur (Buteur ou 1+ point sur PP1)** : Idem, avec le temps de jeu moyen (TOI) et le temps sur Power Play (PP TOI).

### D. Gestion de mise & Alertes (Risk Check)
- Mise conseillée en **unités (ou % de bankroll)** selon la variance NHL.
- **Conditions d'invalidation** : Qu'est-ce qui doit me faire annuler le pari avant le coup d'envoi (ex: changement de gardien partant, joueur clé absent à l'échauffement) ?
`;
}
