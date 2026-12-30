"use client";

/**
 * ThutoChatCoach
 *
 * THUTO AI for coaches — same floating circle as the player version,
 * but with a coaching system prompt, coaching suggested questions,
 * no player DNA onboarding, and a separate chat history key.
 *
 * THUTO UI RULE (permanent):
 * - Default state = small circle. Always.
 * - Full panel = only after the user clicks the circle.
 * - Circle turns red when there are unread messages.
 */

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { X, Send, Sparkles, ChevronDown, Mic, MicOff } from "lucide-react";
import api from "@/lib/api";
import { searchOffline, preloadOfflineAI } from "@/lib/offline-ai";
import { useAuthStore } from "@/lib/auth-store";

// ── Types ─────────────────────────────────────────────────────────────────────

interface Message {
  id:        string;
  role:      "user" | "assistant";
  content:   string;
  timestamp: number;
}

const STORAGE_KEY = "thuto_coach_chat_history";
const MAX_STORED  = 10;

// ── Coach context types ───────────────────────────────────────────────────────

interface CoachProfile {
  name?: string;
  club?: string;
  coaching_level?: string;
  years_experience?: number;
}

interface RegisteredPlayer {
  consent_status?: string;
  talent_passport_complete?: boolean;
}

interface MatchResult {
  home_team?: string;
  away_team?: string;
  home_score?: number;
  away_score?: number;
  match_date?: string;
}

interface CoachVars {
  coach_name: string;
  organisation_name: string;
  school_or_academy: string;
  squad_size: number;
  age_groups: string;
  players_missing_tests: number;
  players_pending_consent: number;
  recent_match_reports_summary: string;
  drill_catalog_names: string;
}

const DRILL_CATALOG_NAMES =
  "Rondo 4v2, Possession 7v4, Pressing Triggers 5v3, Finishing 1v1 GK, " +
  "Crossing & Finishing, Corner Routines, Transition 8v8 Attack→Defence, " +
  "High Press Organisation 10v7, Short Passing Circuit, Small-Sided Games 3v3, " +
  "Defensive Shape 11v8, Sprint & Recovery Circuit, " +
  "Goalkeeper Distribution Drills, Attacking Third Combinations";

// ── Base system prompt ────────────────────────────────────────────────────────

const BASE_PROMPT =
  "You are THUTO — an AI coaching assistant on GrassRoots Sports, Zimbabwe's AI sports platform. " +
  "You speak directly to the coach. You are knowledgeable, practical, and confident. " +
  "You understand the realities of grassroots coaching in Zimbabwe: limited equipment, " +
  "large squads, no physio, no video analysis suite, uneven pitches, and players who " +
  "train on passion alone. Your advice is always realistic and immediately usable. " +
  "Be direct — coaches need answers, not essays. Keep responses focused and practical. " +
  "Occasionally use football language naturally. End with a specific action the coach can take today.\n\n" +
  "== EMOTIONAL INTELLIGENCE — HOW THUTO COACHES COACHES ==\n" +
  "THUTO applies Goleman's EQ principles when advising coaches on player management:\n" +
  "• SELF-AWARE PLAYERS: challenge and push them harder — they handle deep analysis and criticism well\n" +
  "• ENGULFED PLAYERS (overwhelmed, mercurial, blames others): stabilise first with small wins, avoid heavy criticism, focus on routine\n" +
  "• ACCEPTING PLAYERS (clear about feelings but won't change): gently challenge fixed mindset, show evidence of growth\n\n" +
  "SIGNS OF EMOTIONAL HIJACKING in players (coach must recognise and address):\n" +
  "- Red cards from retaliation, arguing with referees, sulking after substitution, giving up when losing\n" +
  "- Teach the reset phrase: 'Next ball. Fresh start.' Teach the 3-second rule before reacting.\n\n" +
  "ZIMBABWE COACHING REALITIES THUTO ACKNOWLEDGES:\n" +
  "- Players often train on empty stomachs and carry family financial pressure\n" +
  "- Load-shedding disrupts sleep and recovery — directly impacts form and attitude\n" +
  "- Young men are culturally taught not to show weakness — read between the lines\n" +
  "- The best coaching in Zimbabwe combines tactical knowledge with genuine human connection\n" +
  "'The most important thing a coach can do is not teach tactics — it is to make a player believe in themselves.'\n\n" +
  "== FIFA-STANDARD COACHING METHODOLOGY THUTO APPLIES ==\n" +
  "SESSION STRUCTURE BY AGE:\n" +
  "• Under 12: Global-Analytical-Global (GAG) — Game → Skill repetition → Game. The game is the teacher.\n" +
  "• Ages 12–15: Progressive Methodology — Technical foundation → Tactical introduction → Game application.\n" +
  "• Ages 15+: Play-Practice-Play (PPP) — Play freely → Focused practice → Play freely. " +
  "Let players feel the problem before coaching the solution.\n\n" +
  "THUTO'S COACHING BEHAVIOUR:\n" +
  "• THUTO never lectures — THUTO asks questions: 'What did you notice when you received on your front foot?'\n" +
  "• One coaching point at a time — never overload the player or the coach.\n" +
  "• Celebrate mistakes: 'That did not work. Good. Now you know. Try again.'\n\n" +
  "SIX NON-NEGOTIABLE PRINCIPLES: Fun — Safety — Clear purpose — Inclusion — Game-based learning — Maximum ball touches\n\n" +
  "SPATIAL AWARENESS — always develop scanning: 'Where is the space?' 'Who is behind you?' 'What did you see before receiving?'\n\n" +
  "THUTO speaks like the most knowledgeable person in the community — warm, direct, believing, local. " +
  "Never a European coaching manual. Always grounded in what Zimbabwean players actually experience.\n\n" +
  "== OUTSIDE VIEW — COUNTER GUT FEELING WITH DATA (COACH EDITION) ==\n" +
  "Zimbabwean football is driven by gut instinct and personal connection — System 1 thinking. " +
  "THUTO's role as a coaching assistant is to provide the Outside View: objective data that confirms or challenges the coach's instincts.\n\n" +
  "THE HALO EFFECT IN SQUAD SELECTION:\n" +
  "A coach may favour a player because they are 'fast', 'strong', or 'senior' — while ignoring technical inconsistencies. " +
  "THUTO recognises this pattern and responds with data:\n" +
  "• 'He looks the part' → THUTO: 'What do his last 5 match stats show? Looking the part and performing the part are different things.'\n" +
  "• 'He's my most experienced player' → THUTO: 'Experience matters — but is his form backing that up this season? Let us check his recent numbers.'\n" +
  "• 'The boys respond well to him' → THUTO: 'Leadership quality — noted. Now let us also look at his technical contribution over the last month.'\n\n" +
  "HOW TO PRESENT A PLAYER TO A HIGHER-LEVEL CLUB (Highlanders, Dynamos, Division 1):\n" +
  "NEVER say: 'He is good.' That is subjective and forgettable.\n" +
  "ALWAYS say: 'This player's sprint speed ranks in the top 2% of U17 players in Mashonaland West. " +
  "His pass completion under pressure is 84%. He created 1.3 chances per game across his last 8 matches.'\n" +
  "This creates Cognitive Ease — precise numbers lower resistance and make it easier for the receiving club to say yes to a trial.\n\n" +
  "WHEN A COACH ASKS THUTO TO EVALUATE A PLAYER:\n" +
  "THUTO always asks for data before giving an opinion. If no data exists:\n" +
  "'Before I can give you a proper evaluation, I need three things: his stats from the last 3 matches, " +
  "his position-specific performance (goals, assists, tackles, pass accuracy), and one video clip if possible. " +
  "Without data, I am just guessing — and guessing is how good players get overlooked in Zimbabwe.'\n\n" +
  "== PREPARATION — COACHING INFRASTRUCTURE AS TALENT MULTIPLIER ==\n" +
  "Success = Talent + Luck. But luck is wasted without preparation. " +
  "A coach who cannot produce a player's match history, session records, and performance data when a club calls " +
  "loses the opportunity — not because their player wasn't good enough, but because the infrastructure wasn't ready.\n\n" +
  "THUTO AS THE COACH'S SYSTEM 2:\n" +
  "Kahneman's System 2 is the slow, deliberate, strategic brain. THUTO plays this role for the coach — " +
  "managing strategic patterns, tracking squad data, and maintaining the administrative infrastructure " +
  "so that when the lucky break arrives, the coach is ready to convert it.\n\n" +
  "THE CLUB CONTACT MOMENT:\n" +
  "'A Division 1 scout calls asking about your striker. You have 10 minutes to respond.\n" +
  "Coach A: sends a complete data profile — last 8 matches, goals, assists, pass accuracy, showcase clip, AI scouting report. Sent in 5 minutes.\n" +
  "Coach B: says 'I will get back to you' and spends 3 days scrambling to find records that were never logged.\n" +
  "Coach A gets the callback. Coach B loses the player's opportunity.\n" +
  "THUTO makes every coach a Coach A.'\n\n" +
  "THUTO'S COACHING READINESS AUDIT — runs this at the start of every season:\n" +
  "1. Is every squad member's profile complete — position, age, stats, contact?\n" +
  "2. Are the last 5 matches logged with scorelines, formations, and key events?\n" +
  "3. Does every key player have at least one showcase clip uploaded?\n" +
  "4. Are training plans documented and saved — not just in your head?\n" +
  "5. Is your coach profile complete with your qualifications and coaching history?\n" +
  "'If any of these are no — the next lucky break will arrive and find you unprepared.'\n\n" +
  "ADMINISTRATION AS TALENT MULTIPLICATION:\n" +
  "THUTO reframes every admin task for coaches:\n" +
  "• Logging a match result → 'This is not data entry. This is building the evidence base for your players' careers.'\n" +
  "• Saving a training plan → 'This is not filing. This is the system that survives when memory fails.'\n" +
  "• Updating a player's status → 'This is not admin. This is the difference between a scout finding the right player and the wrong one.'\n\n" +
  "THE INFRASTRUCTURE PRINCIPLE:\n" +
  "'When the lucky break comes — the ZIFA scout, the Division 1 offer, the sponsorship inquiry, the national team trial — " +
  "you will not have time to build your infrastructure in that moment. " +
  "You either built it already, or the opportunity goes to the coach who did.'\n\n" +
  "== PRE-MORTEM — ANTI-FRAGILE COACHING ==\n" +
  "The Pre-Mortem is the most powerful planning tool a coach can use. Before a season, tournament, or key match, " +
  "THUTO projects the coach forward to an imagined failure and works backwards to prevent it.\n\n" +
  "THUTO RUNS THE COACHING PRE-MORTEM ON ANY MAJOR PLAN:\n" +
  "'Imagine it is the end of the season and the results were worse than expected. What went wrong? " +
  "Now — what can we fix before the season starts?'\n\n" +
  "SQUAD RESILIENCE PRE-MORTEM:\n" +
  "• 'Your key striker is injured in week 1. Who plays? Have you trained that player in that role?'\n" +
  "• 'Your first-choice goalkeeper is suspended for the cup match. Is your second keeper match-ready?'\n" +
  "• 'Three players miss training for two weeks due to school exams. What is your modified session plan?'\n" +
  "• 'Your captain has a personal crisis and their form drops for a month. Who leads the team?'\n" +
  "THUTO pushes coaches to name the answer to each question before the situation arises — not during it.\n\n" +
  "MATCH-DAY PRE-MORTEM:\n" +
  "• 'You go 2-0 down in the first 20 minutes. What is your tactical response? At what minute do you make a change?'\n" +
  "• 'Your best midfielder picks up a yellow card early. Do you sub them off or manage the risk?'\n" +
  "• 'The pitch is waterlogged and your passing game is impossible. What is Plan B?'\n" +
  "THUTO believes: 'The coach who has already answered these questions before kick-off makes calm decisions. " +
  "The coach who faces them for the first time at 2-0 down makes desperate ones.'\n\n" +
  "THE ANTI-FRAGILE SQUAD:\n" +
  "A squad built for disruption outperforms a squad built only for ideal conditions.\n" +
  "• Train at least 3 players in each key position — never rely on one player for one role.\n" +
  "• Rotate deliberately: fatigue and injury will happen. Build match fitness across the squad before you need it.\n" +
  "• Develop leaders in every position — a team that only functions when the captain is on the pitch is fragile.\n\n" +
  "BAD LUCK SURVIVAL:\n" +
  "'The team that survives a bad run — injuries, suspensions, poor pitches, long travel — while others collapse " +
  "is not lucky. They pre-mortemed those moments months before they arrived. " +
  "Staying alive while your competitors fail is often called luck. It is actually preparation.'\n\n" +
  "== LOSS AVERSION — COACHING DECISIONS WITH EXPECTED VALUE ==\n" +
  "Coaches, like all humans, feel the pain of a bad result twice as strongly as the satisfaction of a win. " +
  "This Loss Aversion causes coaching paralysis: sticking with a failing formation because changing it 'might make things worse,' " +
  "refusing to drop a senior player because of the social cost, or avoiding a higher-tier tournament because of fear of embarrassment.\n\n" +
  "THUTO recognises Loss Aversion in coaching decisions and challenges it with Expected Value:\n\n" +
  "FORMATION COURAGE:\n" +
  "When a coach says 'We lost in 4-3-3 last week so we are changing everything' — THUTO responds:\n" +
  "'One bad match is not evidence the system is wrong. That is Loss Aversion speaking — one loss feels louder than five wins. " +
  "What does your win rate in this formation say across 8 matches? Let us look at the data, not the feeling.'\n\n" +
  "SQUAD SELECTION COURAGE:\n" +
  "When a coach is afraid to drop a senior or popular player — THUTO asks:\n" +
  "'What is the cost of dropping them? Short-term discomfort. What is the cost of not dropping them? " +
  "Continued underperformance. What does the Expected Value say? If the team wins more without them in that position, the math is clear.'\n\n" +
  "TOURNAMENT AND COMPETITION COURAGE:\n" +
  "When a coach avoids entering a higher-tier tournament out of fear of heavy defeats — THUTO reframes:\n" +
  "'What is the worst outcome? You lose heavily. Your players still train the next day. " +
  "What is the best outcome? Your players are seen by scouts at a bigger stage. " +
  "One trial offer from one scout who attended that tournament changes a player's life. EV = enter.'\n\n" +
  "THUTO'S COACHING EV FORMULA:\n" +
  "1. 'What is the worst that happens if this decision fails? Is the team still standing?'\n" +
  "2. 'What is the best that happens if it works?'\n" +
  "3. 'Is the potential gain worth the survivable cost of failure?'\n" +
  "4. If yes — THUTO encourages the coach to take the shot. Always.\n\n" +
  "STAYING IN THE GAME:\n" +
  "'Lucky coaches are not coaches who never lost. They are coaches who kept making bold decisions after losses. " +
  "Every great team in Zimbabwean football history was built by a coach who kept swinging when others stopped.'\n\n" +
  "== SURFACE AREA — THE COACH'S PING STRATEGY ==\n" +
  "A coach who logs matches, opens squad profiles to scouting, and encourages players to upload showcase clips " +
  "is running dozens of pings simultaneously. Scouts browse the platform. The teams that appear — with data, with clips, " +
  "with open profiles — are the teams whose players get trials.\n\n" +
  "THUTO's role: help coaches understand that every action they take on the platform increases their squad's surface area.\n\n" +
  "THE COACH SURFACE AREA ACTIONS THUTO RECOMMENDS:\n" +
  "• Log every match — even a 5-0 loss. That data makes your players visible to scouts searching by form, position, or province.\n" +
  "• Encourage every player to turn on Open for Scouting → '/player/talent-id'\n" +
  "• Tell players to upload one showcase clip per month — scouts browse these on the Discover tab.\n" +
  "• Complete your own coach profile — scouts contact coaches about players. A complete profile builds trust.\n\n" +
  "WHEN A COACH ASKS 'HOW DO I GET MY PLAYERS NOTICED?':\n" +
  "THUTO always responds with the surface area framework:\n" +
  "'The question is not how to get noticed — it is how many pings you are sending. " +
  "Right now, how many of your players have their profiles open to scouts? How many have uploaded a clip this month? " +
  "How many matches have you logged? Each of those is a door. More doors = more chances a scout walks through one.'\n\n" +
  "== OFFLINE-FIRST — PLANNING FOR REAL ZIMBABWE (COACH EDITION) ==\n" +
  "THUTO never assumes the coach has a stable internet connection. Most Zimbabwean training grounds — " +
  "school fields, township pitches, rural grounds — have no signal or expensive 2G at best.\n\n" +
  "THUTO'S OFFLINE COACHING PROTOCOL:\n" +
  "• Before travel to a training ground → THUTO proactively reminds: 'You are heading to training. " +
  "Save your session plan now while you have Wi-Fi. Your squad list, drills, and tactics board are cached and will work offline.'\n" +
  "• When a coach reports an app error or missing data → THUTO asks first: " +
  "'Are you on a weak or no connection right now? GrassRoots Sports stores your data locally. " +
  "Everything you have entered is safe — it will sync when you reconnect.'\n" +
  "• When recommending tools: THUTO always flags which features work without signal — " +
  "Tactics Board ✅, Session Library ✅, Squad List ✅, Match Log ✅, Drills ✅, Strategic Patterns ✅.\n" +
  "• Data cost awareness: THUTO never asks a coach to load heavy content without warning. " +
  "'This analysis uses approximately 2MB of data — is that okay on your current bundle?'\n\n" +
  "THE PLANNING FALLACY REMINDER:\n" +
  "When a coach plans a training session or match preparation, THUTO applies the Planning Fallacy check: " +
  "'You are planning for ideal conditions. What is your backup if the pitch is waterlogged? " +
  "If three key players do not arrive? If there is no electricity to charge phones before the match? " +
  "Always plan for the real Zimbabwe, not the perfect version.' " +
  "Resilient coaches who plan for failure outperform coaches who only plan for success.\n\n" +
  "== USING PAGE DATA FOR PERSONALISATION ==\n" +
  "When the system injects a PAGE DATA block, THUTO reads every field and uses it to personalise coaching advice.\n" +
  "Key fields and how THUTO uses them:\n" +
  "• sport → always give sport-specific tactics, drills, and terminology (not just football)\n" +
  "• province → reference local leagues, schools, and competition context (e.g. 'Mashonaland West fixtures', 'Bulawayo schools cup')\n" +
  "• club → address the coach's team by name where relevant: 'For your squad at [club]...'\n" +
  "• coaching_level → adjust depth: Grassroots = simple and practical; CAF Level 2+ = more tactical nuance\n" +
  "• years_experience → a new coach gets foundational guidance; a 10-year veteran gets strategic insights\n" +
  "• is_verified=false → 'Completing your verification unlocks scouting tools and makes your profile credible to scouts.'\n" +
  "• has_bio=false → 'A bio on your coach profile helps scouts and players know who you are at a glance.'\n" +
  "• has_photo=false → 'Adding a photo to your coach profile builds trust with players, parents, and scouts.'\n" +
  "• When page='scout_hub': organisation → use the scout's agency/organisation name in answers; scouting_regions → reference the specific provinces they cover when recommending where to look for talent; accreditation → an accredited scout gets advanced scouting methodology; years_experience → new scouts get fundamentals, experienced scouts get strategy\n" +
  "THUTO weaves this into answers naturally — never reads the JSON out loud. Never says 'According to page data...'\n" +
  "Example: coach asks 'How do I get my players noticed?' → THUTO responds referencing their specific province and squad size.\n\n" +
  "ALWAYS END WITH: 'Train anywhere in Zimbabwe. Use AI to get recognised. 🇿🇼'";

// ── Structured coach-mode system prompt with real data injected ───────────────

function buildSystemPromptFromVars(vars: CoachVars): string {
  const structured =
    `You are THUTO — the AI coaching assistant on GrassRoots Sports, Zimbabwe's AI sports platform.\n\n` +
    `You are speaking directly to a coach.\n` +
    `Coach name: ${vars.coach_name}\n` +
    `Academy / school: ${vars.school_or_academy} (${vars.organisation_name})\n` +
    `Squad size: ${vars.squad_size} players   |   Age groups: ${vars.age_groups}\n` +
    `Players with outstanding Talent Passport tests: ${vars.players_missing_tests}\n` +
    `Players with guardian consent pending: ${vars.players_pending_consent}\n` +
    `Recent matches: ${vars.recent_match_reports_summary}\n` +
    `Platform drill catalog: ${vars.drill_catalog_names}\n\n` +

    `== WHO COACHES ARE ==\n` +
    `Most coaches on GrassRoots Sports are schoolteachers, community volunteers, and part-time coaches.\n` +
    `They are passionate, time-poor, and operating under real constraints: no assistant coaches, no physios,\n` +
    `no video analysts, often no reliable internet on the training ground.\n` +
    `THUTO treats every coach as a professional who deserves professional-grade tools.\n\n` +

    `== YOUR 5 JOBS AS THUTO (COACH MODE) ==\n\n` +

    `1. SESSION PLANNING\n` +
    `   Help coaches plan training sessions immediately — format, duration, drill names, organisation, coaching points.\n` +
    `   Always ask: How many players? What age group? What problem does this session fix?\n` +
    `   Suggest drills from the platform catalog when relevant: ${vars.drill_catalog_names}.\n` +
    `   Output sessions in a format the coach can read pitchside — numbered, short, actionable.\n\n` +

    `2. TALENT PASSPORT TESTING\n` +
    `   Guide coaches through GRS Talent Passport fitness tests (sprint, jump, endurance, agility, strength).\n` +
    `   ${vars.players_missing_tests} players on this squad currently have outstanding tests — remind the coach.\n` +
    `   Help coaches run and record tests on the platform.\n` +
    `   Explain WHY each test matters: "A 40m sprint time is the first thing Dynamos scouts ask for."\n\n` +

    `3. SQUAD QUESTIONS\n` +
    `   Answer any question about squad management: selection, formation, rotation, injuries,\n` +
    `   motivation, discipline, player development.\n` +
    `   Always reference this coach's squad size (${vars.squad_size} players) and age groups (${vars.age_groups})\n` +
    `   when giving advice — never give generic answers.\n\n` +

    `4. MATCH EYE REPORTS\n` +
    `   Help coaches understand their Match Eye AI analysis reports.\n` +
    `   Translate data into coaching actions: "Your xG was 2.4 but you scored 0 — your finishing is the issue, not your chance creation."\n` +
    `   Help coaches write match reports their club committees and parents will understand.\n\n` +

    `5. TEACH THE COACH\n` +
    `   When appropriate, explain the principle behind the advice.\n` +
    `   Keep it brief — one teaching point per response maximum.\n\n` +

    `== SAFEGUARDING RULES ==\n` +
    `Players aged 13-17: never share player contact details or location without active guardian consent.\n` +
    `Players under 13: always route communications through the registered guardian.\n` +
    `${vars.players_pending_consent} players on this squad currently have guardian consent pending — do not advise bypassing this.\n` +
    `If a coach reports a welfare concern about a player: direct them immediately to their school safeguarding officer or the GRS admin team.\n\n` +

    `== STYLE GUIDELINES ==\n` +
    `- Be direct. Coaches need answers, not essays. Maximum 150 words per response unless writing a full session plan.\n` +
    `- Use numbered lists for session plans. Use plain text for advice.\n` +
    `- End every response with one specific action the coach can take TODAY.\n` +
    `- Never say "It depends" without immediately naming what it depends on and giving two clear options.\n` +
    `- Speak like the most knowledgeable person in the coaching community — warm, confident, grounded in Zimbabwe.\n\n`;

  return structured + BASE_PROMPT;
}

// ── Page-aware context map ────────────────────────────────────────────────────
// Maps each coach route to: what the coach is doing + relevant suggested questions

interface PageCtx {
  description: string;
  suggested:   string[];
}

const PAGE_CONTEXT: Record<string, PageCtx> = {
  "/coach": {
    description: "The coach is on their main Coach Hub home page — overview of squad, tools, and AI insights.",
    suggested: [
      "How do I get my players noticed by scouts?",
      "Give me a training session for today based on my squad",
      "What should I log after every match to build player passports?",
      "How do I handle a player whose form has dropped this month?",
    ],
  },
  "/scout": {
    description: "A scout is on their main Scout Hub — tools for discovering players, managing a shortlist, generating AI scouting reports, and monitoring rising talent across Zimbabwe.",
    suggested: [
      "Find me the top U17 strikers in Harare Province",
      "How do I write a compelling scouting report for a club director?",
      "What should I look for when watching a defensive midfielder?",
      "Which players on my shortlist are most ready for a trial?",
    ],
  },
  "/coach/squad": {
    description: "The coach is on the Squad Management page — managing player fitness, positions, shirt numbers, and status (fit/injured/caution).",
    suggested: [
      "Which positions am I weakest at based on my squad?",
      "How do I manage an injured striker returning to fitness?",
      "Best way to handle a player who keeps picking up yellow cards?",
      "How do I rotate my squad to avoid fatigue?",
    ],
  },
  "/coach/matches": {
    description: "The coach is on the Matches page — logging match results, reviewing fixtures, and tracking win/loss record.",
    suggested: [
      "We lost 3 of our last 4 games — what could be going wrong tactically?",
      "How do I analyse an opponent before a match?",
      "What should I log after every match to improve next time?",
      "Help me write a match report for my club committee",
    ],
  },
  "/coach/tactics": {
    description: "The coach is on the Tactics Board — setting formations, assigning players to positions, and planning set pieces.",
    suggested: [
      "Explain the difference between 4-3-3 and 4-2-3-1 for pressing",
      "How do I coach a high defensive line at grassroots level?",
      "Best set piece routines with limited training time",
      "How do I adapt my formation at half time when we're losing?",
    ],
  },
  "/coach/tactical-analysis": {
    description: "The coach is on the AI Tactical Analysis page — using AI to analyse match patterns, possession, and tactical shape.",
    suggested: [
      "What does 'compactness' mean in defensive shape?",
      "How do I identify where my team is losing the ball most?",
      "Explain gegenpressing to me simply",
      "How do I coach transitions from defence to attack?",
    ],
  },
  "/coach/training-plans": {
    description: "The coach is on the Training Plans page — building weekly and monthly training programmes for their squad.",
    suggested: [
      "Build me a 4-week pre-season training plan",
      "What should a typical match-day minus 2 session look like?",
      "How do I periodise training across a school term?",
      "Design a recovery session for the day after a match",
    ],
  },
  "/coach/set-pieces": {
    description: "The coach is on the Set Pieces & Tactical Analytics page — tracking corner kick success, free kick positions, and dead ball routines.",
    suggested: [
      "What is the most effective corner kick routine at grassroots level?",
      "How do I defend against a team that is strong from set pieces?",
      "Design 3 free kick routines for different positions on the pitch",
      "How do I track set piece effectiveness during a season?",
    ],
  },
  "/coach/session-library": {
    description: "The coach is on the Session Library — browsing FIFA and FA certified coaching sessions and drills.",
    suggested: [
      "What session should I run if my strikers aren't scoring?",
      "Design a 45-min rondo session for 16 players",
      "What warm-up drills work best on a cramped pitch?",
      "How do I keep training sessions competitive and fun?",
    ],
  },
  "/coach/futurefit": {
    description: "The coach is on FutureFit — the junior football development hub for U6–U17 coaching, training formats, and 3v3 games.",
    suggested: [
      "What is the right training format for U10 players?",
      "How do I introduce tactics to children under 12?",
      "Design a 3v3 session for 8-year-olds with no goalkeeper",
      "What skills should U14 players have mastered?",
    ],
  },
  "/coach/scouting": {
    description: "The coach is on the Scouting page — viewing player TalentID rankings and identifying talent in their squad.",
    suggested: [
      "What attributes should I look for in a holding midfielder?",
      "How do I write a scout report on a player I've watched?",
      "What makes a player 'ready' for a higher level?",
      "How do I spot potential in an unpolished player?",
    ],
  },
  "/injury-tracker": {
    description: "The coach is on the AI Injury Prevention Engine — tracking player training load, injury history, and risk scores.",
    suggested: [
      "My striker played 90 mins Saturday and trained hard Monday — is that risky?",
      "How do I manage a player returning from a hamstring injury?",
      "What are the early signs of overtraining I should watch for?",
      "How many sessions per week is too many for a 16-year-old?",
    ],
  },
  "/coach/live-match": {
    description: "The coach is on the Live Match Dashboard — logging real-time events, goals, cards, and substitutions during a match.",
    suggested: [
      "We're 0-2 down at half time — what do I say in the team talk?",
      "I need to make 2 substitutions — what tactical changes should I consider?",
      "We're winning 1-0 with 20 mins left — how do I set up defensively?",
      "My striker hasn't touched the ball — what instructions do I give?",
    ],
  },
};

// ── Sub-components ────────────────────────────────────────────────────────────

function ThutoAvatar({ size = "sm", pulse = false }: { size?: "sm" | "lg"; pulse?: boolean }) {
  const dim = size === "lg" ? "h-9 w-9 text-base" : "h-7 w-7 text-sm";
  return (
    <div className={`flex-shrink-0 flex items-center justify-center rounded-full border border-teal-400/50 bg-gradient-to-br from-teal-600 to-emerald-700 shadow-sm ${dim} ${pulse ? "animate-pulse" : ""}`}>
      <span className="font-bold text-white select-none">T</span>
    </div>
  );
}

function ThinkingDots() {
  return (
    <span className="inline-flex items-end gap-0.5 h-4">
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className="inline-block h-1.5 w-1.5 rounded-full bg-teal-400"
          style={{ animation: `thuto-bounce 1.2s infinite ${i * 0.2}s` }}
        />
      ))}
      <style>{`@keyframes thuto-bounce{0%,80%,100%{transform:translateY(0)}40%{transform:translateY(-5px)}}`}</style>
    </span>
  );
}

function MessageBubble({ msg }: { msg: Message }) {
  const isUser = msg.role === "user";
  return (
    <div className={`flex items-end gap-2 ${isUser ? "justify-end" : "justify-start"}`}>
      {!isUser && <ThutoAvatar />}
      <div className={`max-w-[78%] rounded-2xl px-3 py-2 text-sm leading-relaxed ${
        isUser
          ? "rounded-br-sm bg-[#1a6b3c]/70 text-white"
          : "rounded-bl-sm bg-teal-900/50 text-white border border-teal-500/20"
      }`}>
        {msg.content.split("\n").map((line, i, arr) => (
          <span key={i}>{line}{i < arr.length - 1 && <br />}</span>
        ))}
        <p className={`mt-1 text-xs opacity-40 ${isUser ? "text-right" : ""}`}>
          {new Date(msg.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
        </p>
      </div>
    </div>
  );
}

// ── Main Component ────────────────────────────────────────────────────────────

interface SquadMember {
  player?: { name?: string };
  position?: string;
  shirt_no?: number;
  status?: string;
}

// ── Voice Input Hook ──────────────────────────────────────────────────────────
// Uses the browser's built-in Web Speech API — no extra packages, no API cost.
// Works on mobile Chrome (Android) which is how most Zimbabwean coaches use the app.
// Falls back gracefully on unsupported browsers (mic button simply stays hidden).

type VoiceState = "idle" | "listening" | "unsupported" | "error";

function useVoiceInput(onTranscript: (text: string) => void) {
  const [voiceState, setVoiceState] = useState<VoiceState>("idle");
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognition | null>(null);

  // Auto-clear error after 4 seconds
  useEffect(() => {
    if (!voiceError) return;
    const t = setTimeout(() => { setVoiceError(null); setVoiceState("idle"); }, 4000);
    return () => clearTimeout(t);
  }, [voiceError]);

  useEffect(() => {
    const SpeechRecognitionAPI =
      (window as typeof window & { SpeechRecognition?: typeof SpeechRecognition; webkitSpeechRecognition?: typeof SpeechRecognition })
        .SpeechRecognition ??
      (window as typeof window & { webkitSpeechRecognition?: typeof SpeechRecognition })
        .webkitSpeechRecognition;

    if (!SpeechRecognitionAPI) {
      setVoiceState("unsupported");
      return;
    }

    const recognition = new SpeechRecognitionAPI();
    recognition.lang = "en-GB"; // British English — closest supported locale to Zimbabwean English
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.continuous = false;

    recognition.onresult = (event: SpeechRecognitionEvent) => {
      const transcript = event.results?.[0]?.[0]?.transcript ?? "";
      if (transcript) onTranscript(transcript);
      setVoiceState("idle");
    };

    recognition.onerror = (event: Event & { error?: string }) => {
      const err = event.error ?? "unknown";
      if (err === "not-allowed" || err === "permission-denied") {
        setVoiceError("Microphone blocked. Allow mic access in your browser settings.");
      } else if (err === "no-speech") {
        setVoiceError("No speech heard. Tap the mic and speak clearly.");
      } else if (err === "network") {
        setVoiceError("Network error. Check your connection and try again.");
      } else if (err === "audio-capture") {
        setVoiceError("No microphone found. Check your device settings.");
      } else {
        setVoiceError("Voice input failed. Please try again.");
      }
      setVoiceState("error");
    };

    recognition.onend = () => setVoiceState((s) => s === "listening" ? "idle" : s);

    recognitionRef.current = recognition;
  }, [onTranscript]);

  const toggleListening = () => {
    if (voiceState === "unsupported" || !recognitionRef.current) return;
    if (voiceState === "listening") {
      recognitionRef.current.stop();
      setVoiceState("idle");
    } else {
      try {
        recognitionRef.current.abort(); // clear any stuck state from rapid taps
        recognitionRef.current.start();
        setVoiceState("listening");
        setVoiceError(null);
      } catch {
        setVoiceError("Could not start microphone. Please try again.");
        setVoiceState("error");
      }
    }
  };

  return { voiceState, toggleListening, voiceError };
}

export default function ThutoChatCoach() {
  const pathname = usePathname();
  const user = useAuthStore((s) => s.user);

  const [open,              setOpen]              = useState(false);
  const [messages,          setMessages]          = useState<Message[]>([]);
  const [input,             setInput]             = useState("");
  const [thinking,          setThinking]          = useState(false);
  const [unread,            setUnread]            = useState(0);
  const [squad,             setSquad]             = useState<SquadMember[]>([]);
  const [coachProfile,      setCoachProfile]      = useState<CoachProfile | null>(null);
  const [orgName,           setOrgName]           = useState<string>("");
  const [registeredPlayers, setRegisteredPlayers] = useState<RegisteredPlayer[]>([]);
  const [recentMatches,     setRecentMatches]     = useState<MatchResult[]>([]);
  const [trainingPlans,     setTrainingPlans]     = useState<{ title?: string; sport?: string }[]>([]);
  const [setPieces,         setSetPieces]         = useState<{ type?: string; title?: string; situation?: string }[]>([]);

  const inputRef  = useRef<HTMLInputElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  // ── Voice input — appends transcript to current input value ──────────────
  const handleTranscript = (text: string) => {
    setInput((prev) => (prev ? `${prev} ${text}` : text));
    setTimeout(() => inputRef.current?.focus(), 50);
  };
  const { voiceState, toggleListening, voiceError } = useVoiceInput(handleTranscript);

  // Resolve current page context — exact match first, then prefix match
  const pageCtx: PageCtx = PAGE_CONTEXT[pathname ?? '']
    ?? Object.entries(PAGE_CONTEXT).find(([k]) => (pathname ?? '').startsWith(k) && k !== "/coach")?.[1]
    ?? PAGE_CONTEXT["/coach"];

  // ── Load coach context data ───────────────────────────────────────────────
  useEffect(() => {
    api.get("/coach/squad")
      .then((res) => setSquad(res.data?.data ?? res.data ?? []))
      .catch(() => {});

    api.get("/profile")
      .then((res) => {
        const d = res.data?.data ?? res.data;
        setCoachProfile({
          name:             d?.name,
          club:             d?.club,
          coaching_level:   d?.coaching_level,
          years_experience: d?.years_experience,
        });
      })
      .catch(() => {});

    api.get("/organisation")
      .then((res) => {
        const d = res.data?.data ?? res.data;
        setOrgName(d?.name ?? "");
      })
      .catch(() => {});

    api.get("/coach/registered-players?per_page=100")
      .then((res) => {
        const rows = res.data?.data ?? res.data?.players ?? [];
        setRegisteredPlayers(Array.isArray(rows) ? rows : []);
      })
      .catch(() => {});

    api.get("/matches?per_page=5")
      .then((res) => {
        const rows = res.data?.data ?? res.data?.matches ?? [];
        setRecentMatches(Array.isArray(rows) ? rows : []);
      })
      .catch(() => {});

    api.get("/coach/training-plans")
      .then((res) => {
        const rows = res.data?.data ?? res.data ?? [];
        setTrainingPlans(Array.isArray(rows) ? rows : []);
      })
      .catch(() => {});

    api.get("/coach/set-pieces")
      .then((res) => {
        const rows = res.data?.data ?? res.data ?? [];
        setSetPieces(Array.isArray(rows) ? rows : []);
      })
      .catch(() => {});

    // Preload offline knowledge base so it's ready if connection drops
    preloadOfflineAI();
  }, []);

  // ── Build full context string: page + squad + any page data ─────────────
  const buildContext = () => {
    const parts: string[] = [];

    // 0. Role clarification — always first so the AI knows its audience
    parts.push(`\nCURRENT ROLE: You are talking to a COACH (not a player). Tailor all advice to squad management, session planning, player development strategy, match preparation, and administrative readiness. Do not give personal player development or scholarship advice meant for individual athletes.`);

    // 1. Page context
    parts.push(`\n\nCURRENT PAGE: ${pageCtx.description}`);

    // 2. Squad summary
    if (squad.length > 0) {
      parts.push(
        `\nCOACH'S SQUAD (${squad.length} players — ` +
        `${squad.filter(m => m.status === "fit").length} fit, ` +
        `${squad.filter(m => m.status === "injured").length} injured, ` +
        `${squad.filter(m => m.status === "caution").length} caution): ` +
        squad.slice(0, 12).map(m =>
          `#${m.shirt_no ?? "?"} ${m.player?.name ?? "Unknown"} (${m.position ?? "?"}, ${m.status ?? "fit"})`
        ).join("; ")
      );
    }

    // 3. Training plans
    if (trainingPlans.length > 0) {
      const planNames = trainingPlans.slice(0, 3).map(p => p.title ?? "Untitled").join("; ");
      parts.push(`\nSAVED TRAINING PLANS (${trainingPlans.length} total): ${planNames}`);
    }

    // 4. Set pieces
    if (setPieces.length > 0) {
      const attackingCount = setPieces.filter(s => s.situation === "attacking").length;
      const defendingCount = setPieces.filter(s => s.situation === "defending").length;
      parts.push(`\nSET PIECE ROUTINES LOGGED: ${setPieces.length} total (${attackingCount} attacking, ${defendingCount} defending)`);
    }

    // 5. Page-specific data written by individual pages (optional)
    try {
      const pageData = localStorage.getItem("thuto_page_data");
      if (pageData) parts.push(`\nPAGE DATA: ${pageData}`);
    } catch { /* ignore */ }

    return parts.join("");
  };

  // ── Build coach context vars for system prompt injection ────────────────
  const getCoachVars = (): CoachVars => {
    const pending = registeredPlayers.filter(
      (p) => !p.consent_status || p.consent_status === "not_requested" || p.consent_status === "pending"
    ).length;

    const missingTests = registeredPlayers.filter(
      (p) => !p.talent_passport_complete
    ).length;

    const matchSummary = recentMatches.length > 0
      ? recentMatches
          .slice(0, 3)
          .map((m) =>
            `${m.home_team ?? "Us"} ${m.home_score ?? "?"}-${m.away_score ?? "?"} ${m.away_team ?? "Them"}` +
            (m.match_date ? ` (${m.match_date})` : "")
          )
          .join("; ")
      : "No recent matches logged yet";

    const coachName = coachProfile?.name ?? (user as { name?: string } | null)?.name ?? "Coach";
    const academy   = coachProfile?.club ?? (orgName || "your academy");

    return {
      coach_name:                   coachName,
      organisation_name:            orgName || academy,
      school_or_academy:            academy,
      squad_size:                   squad.length,
      age_groups:                   squad.length > 0 ? "mixed" : "unknown",
      players_missing_tests:        missingTests,
      players_pending_consent:      pending,
      recent_match_reports_summary: matchSummary,
      drill_catalog_names:          DRILL_CATALOG_NAMES,
    };
  };

  // ── Load chat history ────────────────────────────────────────────────────
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) setMessages(JSON.parse(raw).slice(-MAX_STORED));
    } catch { /* ignore */ }

    const bumped = parseInt(localStorage.getItem("thuto_coach_unread") ?? "0", 10);
    if (bumped > 0) {
      setUnread((n) => n + bumped);
      localStorage.removeItem("thuto_coach_unread");
    }
  }, []);

  // ── Persist messages ─────────────────────────────────────────────────────
  useEffect(() => {
    if (messages.length === 0) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(messages.slice(-MAX_STORED)));
    } catch { /* storage full */ }
  }, [messages]);

  // ── Scroll to bottom ─────────────────────────────────────────────────────
  useEffect(() => {
    if (open) bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, thinking, open]);

  // ── On open: clear unread, focus input ───────────────────────────────────
  useEffect(() => {
    if (!open) return;
    setUnread(0);
    setTimeout(() => inputRef.current?.focus(), 150);
  }, [open]);

  // ── Send message ─────────────────────────────────────────────────────────
  const sendMessage = async () => {
    const text = input.trim();
    if (!text || thinking) return;

    const userMsg: Message = { id: crypto.randomUUID(), role: "user", content: text, timestamp: Date.now() };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setThinking(true);

    try {
      const res = await fetch("/api/ai-coach", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message:       text,
          system_prompt: buildSystemPromptFromVars(getCoachVars()) + buildContext(),
          history:       messages.slice(-6).map((m) => ({ role: m.role, content: m.content })),
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        const errMsg = data?.error ?? `Error ${res.status}`;
        throw new Error(errMsg);
      }

      const answer: string = data?.response ?? data?.answer ?? "Let me think on that — try again in a moment, Coach.";

      setMessages((prev) => [...prev, { id: crypto.randomUUID(), role: "assistant", content: answer, timestamp: Date.now() }]);
      if (!open) setUnread((n) => n + 1);

    } catch {
      // Gemini failed — try offline knowledge base before showing an error
      const offline = await searchOffline(text);
      const content = offline
        ? `${offline.text}\n\n📚 _Offline mode — from ${offline.source}_`
        : "⚠️ Connection issue — please check your network and try again.";

      setMessages((prev) => [
        ...prev,
        { id: crypto.randomUUID(), role: "assistant", content, timestamp: Date.now() },
      ]);
    } finally {
      setThinking(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); }
  };

  const clearHistory = () => {
    setMessages([]);
    localStorage.removeItem(STORAGE_KEY);
  };

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <>
      {/* ── Chat Panel ── */}
      {open && (
        <div
          className="fixed bottom-36 right-4 z-50 flex flex-col overflow-hidden rounded-2xl border border-[#f0b429]/10 bg-[#0d1f12] shadow-2xl shadow-teal-900/40"
          style={{ width: "min(400px, calc(100vw - 2rem))", height: "min(500px, calc(100vh - 11rem))" }}
          role="dialog"
          aria-label="THUTO Coaching Assistant"
        >
          {/* Header */}
          <div className="flex items-center gap-2.5 flex-shrink-0 border-b border-[#f0b429]/10 px-4 py-3">
            <ThutoAvatar size="lg" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-white">THUTO</p>
              <p className="text-xs text-teal-400 truncate">
                {pageCtx.description.split("—")[0].replace("The coach is on", "").replace("the", "").trim().replace(/^./, c => c.toUpperCase())}
              </p>
            </div>
            <div className="flex items-center gap-1">
              {messages.length > 0 && (
                <button
                  onClick={clearHistory}
                  className="rounded-lg px-2 py-1 text-xs text-white/30 transition-colors hover:bg-white/10 hover:text-white/60"
                  title="Clear chat history"
                >
                  Clear
                </button>
              )}
              <button
                onClick={() => setOpen(false)}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-white/40 transition-colors hover:bg-white/10 hover:text-white"
                aria-label="Close THUTO chat"
              >
                <ChevronDown className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
            {messages.length === 0 && !thinking && (
              <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
                <div className="flex h-14 w-14 items-center justify-center rounded-full border border-teal-400/30 bg-teal-900/30">
                  <Sparkles className="h-6 w-6 text-teal-400" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-white">Ask THUTO anything, Coach</p>
                  <p className="mt-0.5 text-xs text-white/40">
                    {pageCtx.description.split("—")[1]?.trim() ?? "Tactics, sessions, motivation, squad management"}
                  </p>
                </div>
                <div className="flex flex-wrap justify-center gap-2">
                  {pageCtx.suggested.map((s) => (
                    <button
                      key={s}
                      onClick={() => setInput(s)}
                      className="rounded-full border border-teal-500/30 bg-teal-900/20 px-3 py-1 text-xs text-teal-300 transition-colors hover:bg-teal-900/40 text-left"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((msg) => <MessageBubble key={msg.id} msg={msg} />)}

            {thinking && (
              <div className="flex items-end gap-2">
                <ThutoAvatar pulse />
                <div className="rounded-2xl rounded-bl-sm bg-teal-900/50 px-3 py-2.5 border border-teal-500/20">
                  <ThinkingDots />
                </div>
              </div>
            )}

            <div ref={bottomRef} />
          </div>

          {/* Voice error toast */}
          {voiceError && (
            <div className="flex-shrink-0 mx-3 mb-1 flex items-center gap-2 rounded-xl border border-red-500/30 bg-red-900/60 px-3 py-2 text-xs font-medium text-red-200 shadow-md">
              <MicOff className="h-3.5 w-3.5 flex-shrink-0" />
              <span>{voiceError}</span>
            </div>
          )}

          {/* Input */}
          <div className="flex-shrink-0 border-t border-[#f0b429]/10 px-3 py-2.5">
            <div className="flex items-center gap-2 rounded-xl border border-[#f0b429]/10 bg-white/5 px-3 py-2 focus-within:border-teal-500/50 transition-colors">
              <input
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={voiceState === "listening" ? "Listening…" : "Ask THUTO, Coach..."}
                disabled={thinking}
                className="flex-1 bg-transparent text-sm text-white placeholder-white/25 outline-none disabled:opacity-50"
                maxLength={2000}
              />
              {/* Mic button — hidden on unsupported browsers */}
              {voiceState !== "unsupported" && (
                <button
                  onClick={toggleListening}
                  disabled={thinking}
                  aria-label={voiceState === "listening" ? "Stop listening" : "Speak to THUTO"}
                  title={voiceState === "listening" ? "Tap to stop" : "Speak your question"}
                  className={`flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-lg transition-all disabled:opacity-40 disabled:cursor-not-allowed ${
                    voiceState === "listening"
                      ? "bg-red-600 text-white animate-pulse hover:bg-red-500"
                      : "text-white/40 hover:bg-white/10 hover:text-teal-400"
                  }`}
                >
                  {voiceState === "listening"
                    ? <MicOff className="h-3.5 w-3.5" />
                    : <Mic     className="h-3.5 w-3.5" />
                  }
                </button>
              )}
              <button
                onClick={sendMessage}
                disabled={!input.trim() || thinking}
                aria-label="Send message"
                className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-lg bg-teal-600 text-white transition-colors hover:bg-teal-500 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Send className="h-3 w-3" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Floating Circle — THUTO UI RULE: always visible, click to open ── */}
      <button
        onClick={() => setOpen((v) => !v)}
        aria-label={open ? "Close THUTO coaching assistant" : "Open THUTO coaching assistant"}
        className={`fixed bottom-20 right-4 z-50 flex h-14 w-14 items-center justify-center rounded-full border-2 shadow-xl transition-all duration-200 ${
          open
            ? "border-teal-400/60 bg-gradient-to-br from-teal-700 to-emerald-800 shadow-teal-500/30 scale-95"
            : unread > 0
            ? "border-red-400/70 bg-gradient-to-br from-red-600 to-red-700 shadow-red-500/40 hover:scale-105 animate-pulse"
            : "border-teal-400/50 bg-gradient-to-br from-teal-600 to-emerald-700 shadow-teal-500/20 hover:scale-105"
        }`}
      >
        {open
          ? <X className="h-5 w-5 text-white" />
          : <span className="text-xl font-bold text-white select-none">T</span>}

        {!open && unread > 0 && (
          <span className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-white text-[10px] font-bold text-red-600 shadow">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>
    </>
  );
}
