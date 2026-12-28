import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import nodemailer from 'nodemailer';
import { getAppConfig } from '../config';
import {
  addToSuppressionList,
  getEmailById,
  getLeadById,
  getPrototypeByLeadId,
  isSuppressed,
  listEmails,
  listEmailsByLeadId,
  logActivity,
  updateLead,
  upsertEmail,
} from '../db';
import type { EmailComplianceChecks, EmailRecord, Lead, Prototype, ReplyStatus } from '../types';

export function addBusinessDays(start: Date, businessDays: number): Date {
  const result = new Date(start.getTime());
  let added = 0;
  while (added < businessDays) {
    result.setDate(result.getDate() + 1);
    const day = result.getDay();
    if (day !== 0 && day !== 6) {
      added += 1;
    }
  }
  return result;
}

export function createUnsubscribeToken(email: string): string {
  const cfg = getAppConfig();
  return crypto
    .createHmac('sha256', cfg.unsubscribeSecret)
    .update(email.trim().toLowerCase())
    .digest('hex')
    .slice(0, 24);
}

export function verifyUnsubscribeToken(email: string, token: string): boolean {
  const expected = createUnsubscribeToken(email);
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(token.padEnd(expected.length).slice(0, expected.length))) && token === expected;
}

export function buildUnsubscribeUrl(email: string | null): string {
  const cfg = getAppConfig();
  const publicBase = cfg.publicPreviewBaseUrl || 'https://sactanx-eu-previews.netlify.app';
  if (!email) return `${publicBase}/unsubscribe.html`;
  const token = createUnsubscribeToken(email);
  return `${publicBase}/unsubscribe.html?email=${encodeURIComponent(email)}&token=${encodeURIComponent(token)}`;
}

export function countCoreEmailWords(body: string): number {
  const coreOnly = body.split('\n---\n')[0] || body;
  const words = coreOnly
    .replace(/https?:\/\/\S+/g, 'PREVIEWURL')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  return words.length;
}

export type OutreachLang = 'en' | 'de' | 'fr' | 'it' | 'es' | 'pt' | 'nl' | 'pl';

export function detectLeadLanguage(lead: Pick<Lead, 'country' | 'email' | 'businessName' | 'city'>): OutreachLang {
  const email = (lead.email || '').toLowerCase().trim();
  const name = (lead.businessName || '').toLowerCase();
  const country = (lead.country || '').toLowerCase().trim();

  // 1. Strong email TLD / ISP signals (handles border businesses like FR agents listed in CH/ES)
  if (/\.(fr)$|@(orange|wanadoo|sfr|free|laposte|bbox|neuf|cegetel)\.fr$/i.test(email)) return 'fr';
  if (/\.(de|at)$|@(gmx\.de|gmx\.at|web\.de|t-online\.de|freenet\.de|medway\.at|aon\.at|chello\.at)$/i.test(email)) return 'de';
  if (/\.(it)$|@(libero|tiscali|virgilio|alice|tin|pec)\.it$/i.test(email)) return 'it';
  if (/\.(es)$|@(telefonica|movistar|ono)\.(es|net)$/i.test(email)) return 'es';
  if (/\.(pt)$|@(sapo|clix|netcabo)\.pt$/i.test(email)) return 'pt';
  if (/\.(nl)$|@(ziggo|kpnmail|xs4all|hetnet|planet)\.nl$/i.test(email)) return 'nl';
  if (/\.(pl)$|@(wp|onet|interia|o2)\.pl$/i.test(email)) return 'pl';
  if (/\.(co\.uk|uk|ie)$/.test(email)) return 'en';

  // 2. Strong business-name linguistic signals
  if (/\b(imobili[aá]ria|propriedades|consultoria imobili[aá]ria)\b/i.test(name)) return 'pt';
  if (/\b(immobilier|agence immobili[eè]re|cabinet|centre m[eé]dical|centre dentaire|conseils)\b/i.test(name)) return 'fr';
  if (/\b(gmbh|immobilien|praxis|hausarzt|zahnarzt|physiotherapie|bautr[aä]ger|rechtsanwalt)\b/i.test(name)) return 'de';
  if (/\b(studio medico|dott\.|dott\.ssa|immobiliare|ambulatorio|odontoiatr)\b/i.test(name)) return 'it';
  if (/\b(inmobiliaria|cl[ií]nica dental|abogados|asesor[ií]a)\b/i.test(name)) return 'es';
  if (/\b(makelaars|makelaardij|tandarts|huisarts)\b/i.test(name)) return 'nl';
  if (/\b(nieruchomo[sś]ci|gabinet|kancelaria|stomatolog)\b/i.test(name)) return 'pl';

  // 3. Country fallback
  if (country.includes('germany') || country.includes('austria') || country.includes('switzerland')) return 'de';
  if (country.includes('france') || country.includes('belgium') || country.includes('luxembourg')) return 'fr';
  if (country.includes('italy')) return 'it';
  if (country.includes('spain')) return 'es';
  if (country.includes('portugal')) return 'pt';
  if (country.includes('netherlands')) return 'nl';
  if (country.includes('poland')) return 'pl';
  return 'en';
}

export function lintEmailCompliance(lead: Lead, subject: string, body: string, previewUrl: string): EmailComplianceChecks {
  const wordCount = countCoreEmailWords(body);
  const wordCountInRange = wordCount >= 40 && wordCount <= 185;
  const hasBusinessName = body.toLowerCase().includes(lead.businessName.toLowerCase());
  const hasLocation =
    body.toLowerCase().includes(lead.city.toLowerCase()) ||
    Boolean(lead.area && body.toLowerCase().includes(lead.area.toLowerCase())) ||
    body.toLowerCase().includes(lead.country.toLowerCase());
  const hasPreviewUrl = body.includes(previewUrl);
  const hasOptOutFooter =
    /unsubscribe|opt[- ]?out|prefer not to hear|abmelden|d[eé]sinscrire|disiscriv|baja|afmelden|wypisa|cancelar/i.test(body);
  const hasSenderIdentity = /sactanx/i.test(body);
  const noFalseRequestClaim = !/(as you requested|following your request|per your inquiry|as we discussed)/i.test(body);
  const recipientVerifiedValid = Boolean(lead.email && lead.emailVerificationStatus === 'VALID');
  const notSuppressed = !isSuppressed(lead.email);

  const warnings: string[] = [];
  if (!wordCountInRange) warnings.push(`Core body is ${wordCount} words (recommended 40–185 words).`);
  if (!hasBusinessName) warnings.push('Body does not mention the exact business name.');
  if (!hasLocation) warnings.push('Body does not mention the business location.');
  if (!hasPreviewUrl) warnings.push('Unique website preview URL is missing from email body.');
  if (!hasOptOutFooter) warnings.push('Opt-out / unsubscribe notice is missing.');
  if (!hasSenderIdentity) warnings.push('SactanX sender identification is missing.');
  if (!noFalseRequestClaim) warnings.push('Avoid wording that implies the owner requested the prototype.');
  if (!recipientVerifiedValid) {
    warnings.push(
      lead.email
        ? `Email verification status is ${lead.emailVerificationStatus} — only VALID emails are eligible for sending.`
        : 'No verified business email on file yet.'
    );
  }
  if (!notSuppressed) warnings.push('Recipient email is on the unsubscribe suppression list.');
  if (!subject.trim()) warnings.push('Email subject line is empty.');

  const allPassed =
    wordCountInRange &&
    hasBusinessName &&
    hasLocation &&
    hasPreviewUrl &&
    hasOptOutFooter &&
    hasSenderIdentity &&
    noFalseRequestClaim &&
    recipientVerifiedValid &&
    notSuppressed;

  return {
    wordCountInRange,
    wordCount,
    hasBusinessName,
    hasLocation,
    hasPreviewUrl,
    hasOptOutFooter,
    hasSenderIdentity,
    noFalseRequestClaim,
    recipientVerifiedValid,
    notSuppressed,
    allPassed,
    warnings,
  };
}

export function buildInitialEmailCopy(lead: Lead, previewUrl: string): { subject: string; body: string; lang: OutreachLang } {
  const cfg = getAppConfig();
  const lang = detectLeadLanguage(lead);
  const location = lead.area ? `${lead.area}, ${lead.city}` : `${lead.city}, ${lead.country}`;
  const unsubUrl = buildUnsubscribeUrl(lead.email);
  const name = lead.businessName;

  if (lang === 'de') {
    const greeting = lead.ownerName ? `Guten Tag ${lead.ownerName},` : `Guten Tag liebes Team von ${name},`;
    return {
      lang,
      subject: `Individueller Website-Entwurf für ${name}`,
      body: `${greeting}

bei unserer Recherche zu lokalen Unternehmen in ${location} sind wir auf ${name} aufmerksam geworden und haben gesehen, dass aktuell noch keine offizielle Website online ist.

Statt eines allgemeinen Angebots hat unser Team von SactanX bereits einen modernen, mobiloptimierten Website-Prototyp speziell für ${name} erstellt, den Sie sich direkt ansehen können:

${previewUrl}

Dies ist ein unverbindliches Demo-Konzept. Wenn Ihnen die Richtung gefällt, passen wir die Website gern vollständig an Ihr Unternehmen an und bringen sie unter Ihrer eigenen Domain live (inkl. SEO & lokalem Online-Marketing).

Hätten Sie diese Woche 5 Minuten für ein kurzes Feedback?

Beste Grüße,
${cfg.senderName}
SactanX Digital Agency
${cfg.senderEmail} | ${cfg.agencyWebsite}

---
Gesendet von SactanX (${cfg.agencyWebsite}). Keine weiteren Nachrichten gewünscht? Hier abmelden: ${unsubUrl}`,
    };
  }

  if (lang === 'fr') {
    const greeting = lead.ownerName ? `Bonjour ${lead.ownerName},` : `Bonjour l'équipe de ${name},`;
    return {
      lang,
      subject: `Aperçu de site web créé pour ${name}`,
      body: `${greeting}

En effectuant des recherches sur les professionnels à ${location}, nous avons découvert ${name} et remarqué que vous n'aviez pas encore de site web officiel en ligne.

Plutôt que d'envoyer une simple présentation, notre agence SactanX a conçu une maquette interactive et responsive dédiée à ${name} afin que vous puissiez visualiser le résultat dès maintenant :

${previewUrl}

Il s'agit d'un concept de démonstration sans engagement. Si cette direction vous plaît, nous pouvons le personnaliser avec vos informations officielles et le mettre en ligne sur votre propre nom de domaine (web, SEO et marketing digital).

Seriez-vous ouvert à un rapide échange à ce sujet ?

Cordialement,
${cfg.senderName}
SactanX Digital Agency
${cfg.senderEmail} | ${cfg.agencyWebsite}

---
Envoyé par SactanX (${cfg.agencyWebsite}). Pour ne plus recevoir d'e-mails, vous pouvez vous désinscrire ici : ${unsubUrl}`,
    };
  }

  if (lang === 'it') {
    const greeting = lead.ownerName ? `Buongiorno ${lead.ownerName},` : `Buongiorno team di ${name},`;
    return {
      lang,
      subject: `Anteprima sito web creata per ${name}`,
      body: `${greeting}

Durante una ricerca sulle attività locali a ${location}, abbiamo trovato ${name} e notato che al momento non risulta ancora un sito web ufficiale online.

Invece di inviare una proposta generica, il nostro team di SactanX ha realizzato un prototipo moderno e ottimizzato per smartphone pensato appositamente per ${name}:

${previewUrl}

Si tratta di una bozza dimostrativa senza impegno. Se lo stile le piace, possiamo personalizzarlo con i suoi contenuti reali e pubblicarlo sul suo dominio ufficiale per aumentare visibilità e richieste dirette.

Le farebbe piacere confrontarci brevemente su questa idea?

Cordiali saluti,
${cfg.senderName}
SactanX Digital Agency
${cfg.senderEmail} | ${cfg.agencyWebsite}

---
Inviato da SactanX (${cfg.agencyWebsite}). Non desidera altre email? Può disiscriversi qui: ${unsubUrl}`,
    };
  }

  if (lang === 'es') {
    const greeting = lead.ownerName ? `Hola ${lead.ownerName},` : `Hola equipo de ${name},`;
    return {
      lang,
      subject: `Prototipo web personalizado para ${name}`,
      body: `${greeting}

Investigando negocios locales en ${location}, encontramos ${name} y vimos que actualmente aún no cuentan con una página web oficial activa.

En lugar de enviar una propuesta genérica, nuestro equipo en SactanX creó un prototipo web moderno y adaptado a móviles específicamente para ${name} para que puedan verlo en directo:

${previewUrl}

Es un concepto demostrativo sin compromiso. Si les gusta el enfoque, podemos personalizarlo con su marca real y publicarlo en su propio dominio para impulsar su visibilidad local y captar más clientes.

¿Estarían abiertos a una breve charla esta semana?

Un saludo cordial,
${cfg.senderName}
SactanX Digital Agency
${cfg.senderEmail} | ${cfg.agencyWebsite}

---
Enviado por SactanX (${cfg.agencyWebsite}). ¿Prefieres no recibir más correos? Puedes darte de baja aquí: ${unsubUrl}`,
    };
  }

  if (lang === 'pt') {
    const greeting = lead.ownerName ? `Olá ${lead.ownerName},` : `Olá equipa da ${name},`;
    return {
      lang,
      subject: `Protótipo de website criado para ${name}`,
      body: `${greeting}

Ao pesquisar empresas locais em ${location}, encontrámos a ${name} e reparámos que ainda não têm um website oficial online.

Em vez de enviar uma apresentação genérica, a nossa agência SactanX preparou um protótipo moderno e responsivo especialmente para a ${name}, que podem ver agora mesmo:

${previewUrl}

Trata-se de uma demonstração sem compromisso. Se gostarem da direção visual, podemos personalizá-lo com os vossos dados oficiais e lançá-lo no vosso próprio domínio.

Teriam disponibilidade para uma breve conversa?

Com os melhores cumprimentos,
${cfg.senderName}
SactanX Digital Agency
${cfg.senderEmail} | ${cfg.agencyWebsite}

---
Enviado por SactanX (${cfg.agencyWebsite}). Prefere não receber mais emails? Pode cancelar a subscrição aqui: ${unsubUrl}`,
    };
  }

  if (lang === 'nl') {
    const greeting = lead.ownerName ? `Hallo ${lead.ownerName},` : `Hallo team van ${name},`;
    return {
      lang,
      subject: `Website-concept gemaakt voor ${name}`,
      body: `${greeting}

Tijdens ons onderzoek naar lokale bedrijven in ${location} kwamen wij ${name} tegen en zagen dat er momenteel nog geen officiële website online staat.

In plaats van een standaard bericht heeft ons team bij SactanX een modern, mobielvriendelijk website-prototype speciaal voor ${name} gebouwd dat u direct kunt bekijken:

${previewUrl}

Dit is een vrijblijvend demonstratieconcept. Als de richting u aanspreekt, kunnen wij het volledig op maat maken en live zetten op uw eigen domein.

Staat u open voor een kort gesprek hierover?

Met vriendelijke groet,
${cfg.senderName}
SactanX Digital Agency
${cfg.senderEmail} | ${cfg.agencyWebsite}

---
Verzonden door SactanX (${cfg.agencyWebsite}). Geen verdere berichten ontvangen? Hier afmelden: ${unsubUrl}`,
    };
  }

  if (lang === 'pl') {
    const greeting = lead.ownerName ? `Dzień dobry ${lead.ownerName},` : `Dzień dobry zespole ${name},`;
    return {
      lang,
      subject: `Projekt strony internetowej dla ${name}`,
      body: `${greeting}

Analizując lokalne firmy w ${location}, trafiliśmy na ${name} i zauważyliśmy, że firma nie posiada jeszcze oficjalnej strony internetowej.

Zamiast wysyłać ogólną ofertę, nasz zespół w SactanX przygotował nowoczesny, responsywny prototyp strony specjalnie dla ${name}, który można obejrzeć od razu:

${previewUrl}

To niezobowiązująca wersja demonstracyjna. Jeśli kierunek się Państwu spodoba, możemy dopasować ją w pełni do Państwa oferty i uruchomić pod własną domeną.

Czy byliby Państwo otwarci na krótką rozmowę w tym tygodniu?

Pozdrawiam serdecznie,
${cfg.senderName}
SactanX Digital Agency
${cfg.senderEmail} | ${cfg.agencyWebsite}

---
Wysłane przez SactanX (${cfg.agencyWebsite}). Nie chcesz otrzymywać wiadomości? Możesz wypisać się tutaj: ${unsubUrl}`,
    };
  }

  const greeting = lead.ownerName ? `Hi ${lead.ownerName},` : `Hi ${name} team,`;
  return {
    lang: 'en',
    subject: `Custom website demo for ${name}`,
    body: `${greeting}

I came across ${name} while researching local ${lead.industry} businesses in ${location} and noticed you don't have an official website live yet.

Instead of sending a generic pitch, our team at SactanX built a custom, mobile-ready demo website specifically for ${name} so you can see how your business can look online right now:

${previewUrl}

This is a live demonstration concept — if you like the direction, our agency (SactanX) can customize it with your real branding, services, and details and launch it live on your own domain to help boost your local visibility and direct client enquiries.

Would you be open to a quick chat about launching it for ${name}?

Best regards,
${cfg.senderName}
SactanX Digital Agency
${cfg.senderEmail} | ${cfg.agencyWebsite}

---
Sent by SactanX Digital Agency (${cfg.agencyWebsite}). Prefer not to hear from us? Reply "Unsubscribe" or opt out here: ${unsubUrl}`,
  };
}

export function buildFollowUp1Copy(lead: Lead, previewUrl: string): { subject: string; body: string; lang: OutreachLang } {
  const cfg = getAppConfig();
  const lang = detectLeadLanguage(lead);
  const unsubUrl = buildUnsubscribeUrl(lead.email);
  const name = lead.businessName;
  const location = lead.area ? `${lead.area}, ${lead.city}` : `${lead.city}, ${lead.country}`;

  if (lang === 'de') {
    const greeting = lead.ownerName ? `Guten Tag ${lead.ownerName},` : `Guten Tag liebes Team von ${name},`;
    return {
      lang,
      subject: `Kurze Rückfrage: Website-Entwurf für ${name}`,
      body: `${greeting}

ich hoffe, Sie sind gut ins neue Jahr gestartet! Ich wollte kurz nachfragen, ob Sie den Website-Entwurf gesehen haben, den unser Team bei SactanX für ${name} (${location}) erstellt hat:

${previewUrl}

Über 80 % neuer Kunden suchen heute zuerst online. Wenn Ihnen das Konzept gefällt, verwandeln wir diesen Prototyp gern in Ihre fertige, professionelle Unternehmens-Website inklusive lokaler Google-Sichtbarkeit.

Hätten Sie diese Woche kurz Zeit für eine Rückmeldung?

Beste Grüße,
${cfg.senderName}
SactanX Digital Agency
${cfg.senderEmail} | ${cfg.agencyWebsite}

---
Keine weiteren Nachrichten von SactanX gewünscht? Hier abmelden: ${unsubUrl}`,
    };
  }

  if (lang === 'fr') {
    const greeting = lead.ownerName ? `Bonjour ${lead.ownerName},` : `Bonjour l'équipe de ${name},`;
    return {
      lang,
      subject: `Suivi rapide : maquette de site web pour ${name}`,
      body: `${greeting}

J'espère que vous démarrez bien cette nouvelle année. Je me permets un court suivi concernant la maquette de site web que notre agence SactanX a réalisée pour ${name} (${location}) :

${previewUrl}

Si cette présentation vous paraît utile pour attirer davantage de clients en ligne, nous serions ravis de la personnaliser entièrement et de la mettre en ligne sur votre propre domaine.

Qu'en pensez-vous ?

Cordialement,
${cfg.senderName}
SactanX Digital Agency
${cfg.senderEmail} | ${cfg.agencyWebsite}

---
Vous ne souhaitez plus recevoir de suivi de SactanX ? Désinscrivez-vous ici : ${unsubUrl}`,
    };
  }

  if (lang === 'it') {
    const greeting = lead.ownerName ? `Buongiorno ${lead.ownerName},` : `Buongiorno team di ${name},`;
    return {
      lang,
      subject: `Breve aggiornamento: anteprima sito web per ${name}`,
      body: `${greeting}

Spero abbia iniziato al meglio il nuovo anno. Le scrivo un breve promemoria riguardo al prototipo di sito web che il nostro team di SactanX ha preparato per ${name} (${location}):

${previewUrl}

Se le piace la direzione grafica, possiamo trasformarlo nel sito ufficiale completo di ${name}, ottimizzato per Google e smartphone, per generare nuovi contatti locali.

Le farebbe piacere parlarne brevemente questa settimana?

Cordiali saluti,
${cfg.senderName}
SactanX Digital Agency
${cfg.senderEmail} | ${cfg.agencyWebsite}

---
Non desidera altri messaggi da SactanX? Può disiscriversi qui: ${unsubUrl}`,
    };
  }

  if (lang === 'es') {
    const greeting = lead.ownerName ? `Hola ${lead.ownerName},` : `Hola equipo de ${name},`;
    return {
      lang,
      subject: `Breve seguimiento: prototipo web para ${name}`,
      body: `${greeting}

Espero que hayan comenzado muy bien el año. Solo quería confirmar si pudieron revisar el prototipo de página web que nuestro equipo en SactanX diseñó para ${name} (${location}):

${previewUrl}

Si les gusta la idea, podemos personalizarlo con su información oficial y lanzarlo en su propio dominio junto con optimización SEO local.

¿Les interesaría comentarlo en una breve llamada esta semana?

Un saludo cordial,
${cfg.senderName}
SactanX Digital Agency
${cfg.senderEmail} | ${cfg.agencyWebsite}

---
¿Prefieres no recibir más seguimientos de SactanX? Date de baja aquí: ${unsubUrl}`,
    };
  }

  if (lang === 'pt') {
    const greeting = lead.ownerName ? `Olá ${lead.ownerName},` : `Olá equipa da ${name},`;
    return {
      lang,
      subject: `Breve seguimento: protótipo de website para ${name}`,
      body: `${greeting}

Espero que tenham tido um excelente início de ano. Gostaria apenas de saber se tiveram oportunidade de ver o protótipo de website que a nossa agência SactanX criou para a ${name} (${location}):

${previewUrl}

Se considerarem útil para atrair mais clientes online, podemos personalizá-lo por completo e lançá-lo no vosso domínio oficial.

Gostariam de conversar brevemente sobre esta possibilidade?

Com os melhores cumprimentos,
${cfg.senderName}
SactanX Digital Agency
${cfg.senderEmail} | ${cfg.agencyWebsite}

---
Não pretende receber mais emails da SactanX? Cancele aqui: ${unsubUrl}`,
    };
  }

  if (lang === 'nl') {
    const greeting = lead.ownerName ? `Hallo ${lead.ownerName},` : `Hallo team van ${name},`;
    return {
      lang,
      subject: `Korte opvolging: website-concept voor ${name}`,
      body: `${greeting}

Ik hoop dat u een goed begin van het nieuwe jaar heeft gehad. Ik wilde kort opvolgen of u het website-prototype heeft kunnen bekijken dat ons team bij SactanX voor ${name} (${location}) heeft gemaakt:

${previewUrl}

Als dit aansluit bij wat u zoekt, kunnen we dit volledig aanpassen aan uw bedrijf en live zetten op uw eigen domein.

Zou u deze week even kort willen overleggen?

Met vriendelijke groet,
${cfg.senderName}
SactanX Digital Agency
${cfg.senderEmail} | ${cfg.agencyWebsite}

---
Geen verdere opvolging van SactanX ontvangen? Meld u hier af: ${unsubUrl}`,
    };
  }

  if (lang === 'pl') {
    const greeting = lead.ownerName ? `Dzień dobry ${lead.ownerName},` : `Dzień dobry zespole ${name},`;
    return {
      lang,
      subject: `Krótkie przypomnienie: projekt strony dla ${name}`,
      body: `${greeting}

Mam nadzieję, że dobrze rozpoczęli Państwo nowy rok. Chciałem krótko zapytać, czy udało się obejrzeć projekt strony internetowej przygotowany przez SactanX dla ${name} (${location}):

${previewUrl}

Jeśli kierunek się Państwu podoba, możemy dopracować szczegóły i uruchomić pełną stronę na Państwa własnej domenie.

Czy byliby Państwo zainteresowani krótką rozmową?

Pozdrawiam serdecznie,
${cfg.senderName}
SactanX Digital Agency
${cfg.senderEmail} | ${cfg.agencyWebsite}

---
Nie chcesz otrzymywać dalszych wiadomości od SactanX? Wypisz się tutaj: ${unsubUrl}`,
    };
  }

  const greeting = lead.ownerName ? `Hi ${lead.ownerName},` : `Hi ${name} team,`;
  return {
    lang: 'en',
    subject: `Quick follow-up: custom website preview for ${name}`,
    body: `${greeting}

Hope your new year is off to a great start! Just following up on the custom website concept our team at SactanX created for ${name} in ${location}:

${previewUrl}

I'd love to know what you think. If you find it useful, we can customize it with your real branding, services, and contact details and launch it on your official domain.

Would you be open to a quick chat this week?

Best regards,
${cfg.senderName}
SactanX Digital Agency
${cfg.senderEmail} | ${cfg.agencyWebsite}

---
Prefer no further follow-ups from SactanX? Opt out here: ${unsubUrl}`,
  };
}

export function buildFollowUp2Copy(lead: Lead, previewUrl: string): { subject: string; body: string; lang: OutreachLang } {
  const cfg = getAppConfig();
  const lang = detectLeadLanguage(lead);
  const unsubUrl = buildUnsubscribeUrl(lead.email);
  const name = lead.businessName;
  const location = lead.area ? `${lead.area}, ${lead.city}` : `${lead.city}, ${lead.country}`;

  if (lang === 'de') {
    const greeting = lead.ownerName ? `Guten Tag ${lead.ownerName},` : `Guten Tag liebes Team von ${name},`;
    return {
      lang,
      subject: `Letzte kurze Nachricht — Website-Konzept für ${name}`,
      body: `${greeting}

ich melde mich ein letztes Mal wegen des unverbindlichen Website-Entwurfs, den unser Team bei SactanX für ${name} (${location}) erstellt hat:

${previewUrl}

Keinerlei Druck — falls eine neue Website aktuell keine Priorität hat, schreibe ich nicht weiter nach. Sollten Sie das Thema später angehen wollen, antworten Sie einfach kurz auf diese E-Mail.

Weiterhin viel Erfolg für ${name},
${cfg.senderName}
SactanX Digital Agency
${cfg.senderEmail} | ${cfg.agencyWebsite}

---
Von zukünftigen Nachrichten abmelden: ${unsubUrl}`,
    };
  }

  if (lang === 'fr') {
    const greeting = lead.ownerName ? `Bonjour ${lead.ownerName},` : `Bonjour l'équipe de ${name},`;
    return {
      lang,
      subject: `Dernier message — concept de site web pour ${name}`,
      body: `${greeting}

Je vous écris une dernière fois au sujet de la maquette de site web préparée par SactanX pour ${name} (${location}) :

${previewUrl}

Aucune pression — si la création d'un site officiel n'est pas prioritaire en ce moment, je ne vous relancerai plus. Si vous souhaitez en discuter plus tard, il vous suffira de répondre à ce message.

Très belle continuation à ${name},
${cfg.senderName}
SactanX Digital Agency
${cfg.senderEmail} | ${cfg.agencyWebsite}

---
Se désinscrire des prochains messages : ${unsubUrl}`,
    };
  }

  if (lang === 'it') {
    const greeting = lead.ownerName ? `Buongiorno ${lead.ownerName},` : `Buongiorno team di ${name},`;
    return {
      lang,
      subject: `Ultimo breve messaggio — prototipo sito per ${name}`,
      body: `${greeting}

Le scrivo un'ultima volta in merito alla bozza di sito web realizzata da SactanX per ${name} (${location}):

${previewUrl}

Nessuna pressione: se avere un sito ufficiale non è una priorità in questo momento, non la disturberò ulteriormente. Quando vorrà approfondire, le basterà rispondere a questa email.

Le auguro il meglio per ${name},
${cfg.senderName}
SactanX Digital Agency
${cfg.senderEmail} | ${cfg.agencyWebsite}

---
Per non ricevere più email, può disiscriversi qui: ${unsubUrl}`,
    };
  }

  if (lang === 'es') {
    const greeting = lead.ownerName ? `Hola ${lead.ownerName},` : `Hola equipo de ${name},`;
    return {
      lang,
      subject: `Última nota breve — concepto web para ${name}`,
      body: `${greeting}

Les envío una última nota respecto al prototipo web que nuestro equipo en SactanX preparó para ${name} (${location}):

${previewUrl}

Sin ningún compromiso — si lanzar una web oficial no es prioridad ahora mismo, no volveré a escribirles. Si en el futuro desean explorarlo, solo respondan a este correo.

Mucho éxito para ${name},
${cfg.senderName}
SactanX Digital Agency
${cfg.senderEmail} | ${cfg.agencyWebsite}

---
Darse de baja de futuros mensajes: ${unsubUrl}`,
    };
  }

  if (lang === 'pt') {
    const greeting = lead.ownerName ? `Olá ${lead.ownerName},` : `Olá equipa da ${name},`;
    return {
      lang,
      subject: `Última nota breve — conceito de website para ${name}`,
      body: `${greeting}

Envio apenas uma última mensagem sobre o protótipo de website que a SactanX preparou para a ${name} (${location}):

${previewUrl}

Sem qualquer pressão — se um website oficial não for prioridade neste momento, não voltarei a insistir. Caso queiram avançar mais tarde, basta responder a este email.

Continuação de muito sucesso,
${cfg.senderName}
SactanX Digital Agency
${cfg.senderEmail} | ${cfg.agencyWebsite}

---
Cancelar subscrição de futuras mensagens: ${unsubUrl}`,
    };
  }

  if (lang === 'nl') {
    const greeting = lead.ownerName ? `Hallo ${lead.ownerName},` : `Hallo team van ${name},`;
    return {
      lang,
      subject: `Laatste korte bericht — website-concept voor ${name}`,
      body: `${greeting}

Ik stuur nog één laatste kort bericht over het website-concept dat SactanX voor ${name} (${location}) heeft opgesteld:

${previewUrl}

Geen enkele druk — als een officiële website nu geen prioriteit heeft, laat ik het hierbij. Mocht u er later eens naar willen kijken, dan kunt u altijd op deze e-mail reageren.

Veel succes gewenst,
${cfg.senderName}
SactanX Digital Agency
${cfg.senderEmail} | ${cfg.agencyWebsite}

---
Afmelden voor toekomstige berichten: ${unsubUrl}`,
    };
  }

  if (lang === 'pl') {
    const greeting = lead.ownerName ? `Dzień dobry ${lead.ownerName},` : `Dzień dobry zespole ${name},`;
    return {
      lang,
      subject: `Ostatnia krótka wiadomość — koncepcja strony dla ${name}`,
      body: `${greeting}

Piszę po raz ostatni w sprawie projektu strony internetowej przygotowanego przez SactanX dla ${name} (${location}):

${previewUrl}

Bez żadnej presji — jeśli uruchomienie oficjalnej strony nie jest teraz priorytetem, nie będę już wracać z kolejną wiadomością. Gdyby temat stał się aktualny, wystarczy odpowiedzieć na tego maila.

Życzę dalszych sukcesów,
${cfg.senderName}
SactanX Digital Agency
${cfg.senderEmail} | ${cfg.agencyWebsite}

---
Wypisz się z przyszłych wiadomości: ${unsubUrl}`,
    };
  }

  const greeting = lead.ownerName ? `Hi ${lead.ownerName},` : `Hi ${name} team,`;
  return {
    lang: 'en',
    subject: `Closing the loop — website concept for ${name}`,
    body: `${greeting}

I wanted to send one last quick note regarding the concept website our team at SactanX put together for ${name} in ${location} (${previewUrl}).

No pressure at all — if building an official website isn't a priority right now, I won't follow up again. If you'd like to explore it anytime, just reply to this email.

Wishing you continued success,
${cfg.senderName}
SactanX Digital Agency
${cfg.senderEmail} | ${cfg.agencyWebsite}

---
Opt out of future messages: ${unsubUrl}`,
  };
}

/**
 * Generates a personalized initial cold email draft for a lead with an existing prototype.
 * ALWAYS enters AWAITING_APPROVAL (never auto-sent).
 */
export async function generatePersonalizedEmail(lead: Lead, prototype?: Prototype | null): Promise<EmailRecord> {
  const proto = prototype || getPrototypeByLeadId(lead.id);
  if (!proto) {
    throw new Error(`Cannot generate outreach email for "${lead.businessName}" before a website prototype exists.`);
  }

  const previewUrl = proto.stagingUrl || proto.localPreviewUrl;
  const base = buildInitialEmailCopy(lead, previewUrl);
  const subject = base.subject;
  let body = base.body;

  // Optional Gemini personalization pass while strictly enforcing compliance constraints
  const cfg = getAppConfig();
  if (cfg.geminiApiKey) {
    try {
      const greeting = lead.ownerName ? `Hi ${lead.ownerName},` : `Hi ${lead.businessName} team,`;
      const location = lead.area ? `${lead.area}, ${lead.city}` : `${lead.city}, ${lead.country}`;
      const prompt = `Refine this short, warm, human-sounding B2B cold email for SactanX.
STRICT REQUIREMENTS:
- Start with "${greeting}".
- Mention "${lead.businessName}", "${lead.industry}", and "${location}" naturally in the first two sentences.
- Include this EXACT URL on its own line: ${previewUrl}
- Keep total word count strictly between 70 and 100 words (before the signature).
- One simple, non-pushy CTA question.
- Never imply the recipient asked for this website.
- End with:
Best regards,
${cfg.senderName}
SactanX
${cfg.senderEmail}
${cfg.agencyWebsite}
Return plain text only (no markdown code fences, no subject line).`;

      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        cfg.geminiModel
      )}:generateContent?key=${encodeURIComponent(cfg.geminiApiKey)}`;
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { temperature: 0.4 } }),
        signal: AbortSignal.timeout(12000),
      });
      if (res.ok) {
        const json = (await res.json()) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
        const aiText = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (aiText) {
          const withFooter = `${aiText}\n\n---\nSent by SactanX Digital Agency (${cfg.agencyWebsite}). Prefer not to hear from us? Unsubscribe instantly: ${buildUnsubscribeUrl(
            lead.email
          )}`;
          const check = lintEmailCompliance(lead, subject, withFooter, previewUrl);
          if (check.wordCountInRange && check.hasBusinessName && check.hasLocation && check.hasPreviewUrl && check.noFalseRequestClaim) {
            body = withFooter;
          }
        }
      }
    } catch {
      // Keep clean verified template
    }
  }

  const compliance = lintEmailCompliance(lead, subject, body, previewUrl);
  const existingInitial = listEmailsByLeadId(lead.id).find((e) => e.sequenceStep === 1);

  const saved = upsertEmail({
    id: existingInitial?.id,
    leadId: lead.id,
    prototypeId: proto.id,
    sequenceStep: 1,
    toEmail: lead.email,
    subject,
    body,
    previewUrl,
    wordCount: compliance.wordCount,
    complianceChecks: compliance,
    approvalStatus: 'AWAITING_APPROVAL',
    sendingStatus: 'DRAFT',
    replyStatus: existingInitial?.replyStatus || 'NONE',
    scheduledFor: null,
    sentAt: existingInitial?.sentAt || null,
    repliedAt: existingInitial?.repliedAt || null,
    deliveryLog: existingInitial?.deliveryLog || {},
  });

  updateLead(lead.id, { outreachStatus: 'AWAITING_APPROVAL' });
  logActivity(lead.id, 'EMAIL_DRAFTED', `Generated personalized email draft (${compliance.wordCount} words) for ${lead.businessName} — awaiting human approval`, {
    emailId: saved.id,
    wordCount: compliance.wordCount,
    compliancePassed: compliance.allPassed,
  });

  return saved;
}

export function editDraftEmail(emailId: string, subject: string, body: string): EmailRecord {
  const existing = getEmailById(emailId);
  if (!existing) throw new Error('Email record not found');
  const lead = getLeadById(existing.leadId);
  if (!lead) throw new Error('Lead not found');

  const compliance = lintEmailCompliance(lead, subject, body, existing.previewUrl);
  const updated = upsertEmail({
    ...existing,
    subject: subject.trim(),
    body: body.trim(),
    wordCount: compliance.wordCount,
    complianceChecks: compliance,
  });
  logActivity(lead.id, 'EMAIL_EDITED', `Edited outreach email for ${lead.businessName} (${compliance.wordCount} words)`, {
    emailId,
  });
  return updated;
}

async function deliverEmailTransport(email: EmailRecord): Promise<{
  sendingStatus: 'SENT_LIVE' | 'SENT_SAFE_PREVIEW' | 'FAILED';
  deliveryLog: Record<string, unknown>;
}> {
  const cfg = getAppConfig();
  const to = email.toEmail!;

  if (cfg.outreachDeliveryMode === 'live' && cfg.resendApiKey) {
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${cfg.resendApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: `${cfg.senderName} <${cfg.senderEmail}>`,
          to: [to],
          subject: email.subject,
          text: email.body,
          headers: {
            'List-Unsubscribe': `<${buildUnsubscribeUrl(to)}>`,
          },
        }),
      });
      const data = await res.json();
      if (res.ok) {
        return { sendingStatus: 'SENT_LIVE', deliveryLog: { provider: 'Resend', response: data, sentAt: new Date().toISOString() } };
      }
      return { sendingStatus: 'FAILED', deliveryLog: { provider: 'Resend', error: data } };
    } catch (err) {
      return { sendingStatus: 'FAILED', deliveryLog: { provider: 'Resend', error: err instanceof Error ? err.message : String(err) } };
    }
  }

  if (cfg.outreachDeliveryMode === 'live' && cfg.smtpHost && cfg.smtpUser && cfg.smtpPass) {
    try {
      const transporter = nodemailer.createTransport({
        host: cfg.smtpHost,
        port: cfg.smtpPort,
        secure: cfg.smtpPort === 465,
        auth: { user: cfg.smtpUser, pass: cfg.smtpPass },
      });
      const info = await transporter.sendMail({
        from: `"${cfg.senderName}" <${cfg.smtpFrom}>`,
        to,
        subject: email.subject,
        text: email.body,
        headers: { 'List-Unsubscribe': `<${buildUnsubscribeUrl(to)}>` },
      });
      return {
        sendingStatus: 'SENT_LIVE',
        deliveryLog: { provider: 'SMTP', messageId: info.messageId, accepted: info.accepted, sentAt: new Date().toISOString() },
      };
    } catch (err) {
      return { sendingStatus: 'FAILED', deliveryLog: { provider: 'SMTP', error: err instanceof Error ? err.message : String(err) } };
    }
  }

  // Connected Gmail CLI delivery (when user explicitly clicks APPROVE & SEND and OUTREACH_DELIVERY_MODE=gmail)
  if (process.env.OUTREACH_DELIVERY_MODE === 'gmail') {
    const tmpFile = path.join(os.tmpdir(), `sactanx-send-${email.id}.txt`);
    try {
      fs.writeFileSync(tmpFile, email.body, 'utf8');
      const safeSubject = email.subject
        .replace(/"/g, "'")
        .replace(/%/g, ' percent')
        .replace(/&/g, ' and ')
        .replace(/[|<>]/g, '-')
        .replace(/\s+/g, ' ')
        .trim();
      const cmdArgs = ['mutate', 'send', '--to', to, '--subject', safeSubject, '--body-file', tmpFile].map((a) =>
        /\s/.test(a) ? `"${a}"` : a
      );
      const res = spawnSync(`gmail ${cmdArgs.join(' ')}`, { encoding: 'utf8', shell: true, timeout: 25000 });
      const output = `${res.stdout || ''}\n${res.stderr || ''}`.trim();
      if (res.status === 0) {
        return {
          sendingStatus: 'SENT_LIVE',
          deliveryLog: { provider: 'Gmail CLI', response: output, sentAt: new Date().toISOString() },
        };
      }
      return { sendingStatus: 'FAILED', deliveryLog: { provider: 'Gmail CLI', error: output } };
    } catch (err) {
      return {
        sendingStatus: 'FAILED',
        deliveryLog: { provider: 'Gmail CLI', error: err instanceof Error ? err.message : String(err) },
      };
    } finally {
      try {
        fs.unlinkSync(tmpFile);
      } catch {
        // ignore cleanup error
      }
    }
  }

  // Safe Preview Mode (default until live SMTP/Resend/Gmail & SPF/DKIM/DMARC are configured)
  return {
    sendingStatus: 'SENT_SAFE_PREVIEW',
    deliveryLog: {
      provider: 'SactanX Safe Preview Dispatched Log',
      mode: 'safe_preview',
      note: 'Email passed human approval & compliance checks. Logged cleanly without external SMTP transmission (set OUTREACH_DELIVERY_MODE=live + RESEND_API_KEY or SMTP_* for live sending).',
      from: `${cfg.senderName} <${cfg.senderEmail}>`,
      to,
      subject: email.subject,
      listUnsubscribeHeader: buildUnsubscribeUrl(to),
      dispatchedAt: new Date().toISOString(),
    },
  };
}

/**
 * Human Approval Gate -> APPROVE & SEND
 * Strictly enforces: valid verified email, not suppressed, and schedules 4-business-day & 7-business-day follow-ups.
 */
export async function approveAndSendEmail(emailId: string): Promise<{
  email: EmailRecord;
  followUpsScheduled: EmailRecord[];
}> {
  const email = getEmailById(emailId);
  if (!email) throw new Error('Email draft not found');
  const lead = getLeadById(email.leadId);
  if (!lead) throw new Error('Lead not found');

  if (!lead.email) {
    throw new Error(`Cannot send email: "${lead.businessName}" has no verified email address.`);
  }
  if (isSuppressed(lead.email)) {
    throw new Error(`Sending blocked: "${lead.email}" is on the unsubscribe suppression list.`);
  }
  if (lead.emailVerificationStatus !== 'VALID') {
    throw new Error(
      `Sending blocked: email "${lead.email}" has verification status "${lead.emailVerificationStatus}". Only VALID emails are eligible for outreach.`
    );
  }

  const rechecked = lintEmailCompliance(lead, email.subject, email.body, email.previewUrl);
  if (!rechecked.noFalseRequestClaim || !rechecked.hasOptOutFooter) {
    throw new Error(`Compliance guard blocked sending: ${rechecked.warnings.join(' ')}`);
  }

  const delivery = await deliverEmailTransport({ ...email, toEmail: lead.email });
  const now = new Date();
  const sentAt = delivery.sendingStatus === 'FAILED' ? null : now.toISOString();

  const updatedEmail = upsertEmail({
    ...email,
    toEmail: lead.email,
    complianceChecks: rechecked,
    approvalStatus: 'APPROVED',
    sendingStatus: delivery.sendingStatus,
    sentAt,
    deliveryLog: delivery.deliveryLog,
  });

  const followUpsScheduled: EmailRecord[] = [];
  if (email.sequenceStep === 1 && delivery.sendingStatus !== 'FAILED') {
    const existingAll = listEmailsByLeadId(lead.id);
    const fu1Date = addBusinessDays(now, 4);
    const fu2Date = addBusinessDays(fu1Date, 7);

    if (!existingAll.some((e) => e.sequenceStep === 2)) {
      const fu1 = buildFollowUp1Copy(lead, email.previewUrl);
      const fu1Checks = lintEmailCompliance(lead, fu1.subject, fu1.body, email.previewUrl);
      followUpsScheduled.push(
        upsertEmail({
          leadId: lead.id,
          prototypeId: email.prototypeId,
          sequenceStep: 2,
          toEmail: lead.email,
          subject: fu1.subject,
          body: fu1.body,
          previewUrl: email.previewUrl,
          wordCount: fu1Checks.wordCount,
          complianceChecks: fu1Checks,
          approvalStatus: 'APPROVED',
          sendingStatus: 'QUEUED',
          replyStatus: 'NONE',
          scheduledFor: fu1Date.toISOString(),
          sentAt: null,
          repliedAt: null,
          deliveryLog: { rule: 'Follow-Up #1 scheduled +4 business days after initial send' },
        })
      );
    }

    if (!existingAll.some((e) => e.sequenceStep === 3)) {
      const fu2 = buildFollowUp2Copy(lead, email.previewUrl);
      const fu2Checks = lintEmailCompliance(lead, fu2.subject, fu2.body, email.previewUrl);
      followUpsScheduled.push(
        upsertEmail({
          leadId: lead.id,
          prototypeId: email.prototypeId,
          sequenceStep: 3,
          toEmail: lead.email,
          subject: fu2.subject,
          body: fu2.body,
          previewUrl: email.previewUrl,
          wordCount: fu2Checks.wordCount,
          complianceChecks: fu2Checks,
          approvalStatus: 'APPROVED',
          sendingStatus: 'QUEUED',
          replyStatus: 'NONE',
          scheduledFor: fu2Date.toISOString(),
          sentAt: null,
          repliedAt: null,
          deliveryLog: { rule: 'Follow-Up #2 scheduled +7 business days after Follow-Up #1' },
        })
      );
    }

    updateLead(lead.id, { outreachStatus: 'EMAIL_SENT' });
    logActivity(
      lead.id,
      'EMAIL_SENT',
      `Approved & sent initial email to ${lead.businessName} (${lead.email}) via ${delivery.sendingStatus}. Scheduled Follow-Up #1 (+4 bus. days) & #2 (+7 bus. days).`,
      { emailId: updatedEmail.id, mode: delivery.sendingStatus }
    );
  }

  return { email: updatedEmail, followUpsScheduled };
}

/**
 * Reject a lead during human review — cancels all draft/queued emails.
 */
export function rejectLeadOutreach(leadId: string, reason = 'Rejected during human approval review') {
  const lead = getLeadById(leadId);
  if (!lead) throw new Error('Lead not found');

  const emails = listEmailsByLeadId(leadId);
  for (const e of emails) {
    if (e.sendingStatus === 'DRAFT' || e.sendingStatus === 'QUEUED') {
      upsertEmail({
        ...e,
        approvalStatus: 'REJECTED',
        sendingStatus: 'CANCELLED',
        deliveryLog: { ...e.deliveryLog, rejectedReason: reason },
      });
    }
  }

  const updated = updateLead(leadId, { outreachStatus: 'REJECTED' })!;
  logActivity(leadId, 'LEAD_REJECTED', `Rejected lead ${lead.businessName} (${reason})`, { reason });
  return updated;
}

/**
 * Record reply, interest, meeting, conversion, objection, or unsubscribe.
 * Immediately stops all pending follow-ups.
 */
export function recordOutreachOutcome(leadId: string, outcome: Exclude<ReplyStatus, 'NONE'>) {
  const lead = getLeadById(leadId);
  if (!lead) throw new Error('Lead not found');

  const now = new Date().toISOString();
  const emails = listEmailsByLeadId(leadId);

  // Stop all pending follow-ups immediately!
  for (const e of emails) {
    if (e.sendingStatus === 'QUEUED' || e.sendingStatus === 'DRAFT') {
      upsertEmail({
        ...e,
        sendingStatus: 'CANCELLED',
        deliveryLog: { ...e.deliveryLog, cancelledReason: `Auto-stopped because lead status changed to ${outcome}` },
      });
    } else if (e.sequenceStep === 1) {
      upsertEmail({
        ...e,
        replyStatus: outcome,
        repliedAt: now,
      });
    }
  }

  if ((outcome === 'UNSUBSCRIBED' || outcome === 'OBJECTED') && lead.email) {
    addToSuppressionList(lead.email, `Lead ${outcome.toLowerCase()} during outreach`, outcome);
  }

  const mappedLeadStatus =
    outcome === 'UNSUBSCRIBED' || outcome === 'OBJECTED'
      ? 'UNSUBSCRIBED'
      : outcome === 'CONVERTED'
        ? 'CONVERTED'
        : outcome === 'MEETING_BOOKED'
          ? 'MEETING_BOOKED'
          : outcome === 'INTERESTED'
            ? 'INTERESTED'
            : 'REPLIED';

  const updated = updateLead(leadId, { outreachStatus: mappedLeadStatus })!;
  logActivity(
    leadId,
    `OUTREACH_${outcome}`,
    `Recorded ${outcome} for ${lead.businessName}. All pending follow-up emails automatically stopped.`,
    { outcome }
  );
  return updated;
}

/**
 * Syncs any unsent AWAITING_APPROVAL draft email for a lead when its verified email
 * or live staging preview URL changes, preventing stale URLs or stale compliance flags.
 */
export function syncDraftEmailForLead(leadId: string): EmailRecord | null {
  const lead = getLeadById(leadId);
  if (!lead) return null;
  const proto = getPrototypeByLeadId(leadId);
  const existingDraft = listEmailsByLeadId(leadId).find(
    (e) => e.sequenceStep === 1 && e.approvalStatus === 'AWAITING_APPROVAL' && e.sendingStatus === 'DRAFT'
  );
  if (!existingDraft) return null;

  const latestPreviewUrl = proto?.stagingUrl || proto?.localPreviewUrl || existingDraft.previewUrl;
  let updatedBody = existingDraft.body;

  if (existingDraft.previewUrl && latestPreviewUrl !== existingDraft.previewUrl) {
    updatedBody = updatedBody.split(existingDraft.previewUrl).join(latestPreviewUrl);
  }

  // Refresh signed unsubscribe link if email changed
  const newUnsubUrl = buildUnsubscribeUrl(lead.email);
  updatedBody = updatedBody.replace(/Unsubscribe instantly:\s*https?:\/\/\S+/i, `Unsubscribe instantly: ${newUnsubUrl}`);

  const compliance = lintEmailCompliance(lead, existingDraft.subject, updatedBody, latestPreviewUrl);
  return upsertEmail({
    ...existingDraft,
    toEmail: lead.email,
    previewUrl: latestPreviewUrl,
    body: updatedBody,
    wordCount: compliance.wordCount,
    complianceChecks: compliance,
  });
}

/**
 * Trigger due follow-ups manually, by specific email ID, or via cron scheduler.
 * Strictly skips & cancels any lead that replied, objected, unsubscribed, or was suppressed.
 */
export async function processDueFollowUps(forceSendEmailId?: string): Promise<{
  sent: EmailRecord[];
  cancelledCount: number;
}> {
  const sent: EmailRecord[] = [];
  let cancelledCount = 0;
  const now = new Date();

  const candidates: EmailRecord[] = forceSendEmailId
    ? (() => {
        const single = getEmailById(forceSendEmailId);
        return single && single.sendingStatus === 'QUEUED' ? [single] : [];
      })()
    : listEmails().filter((e) => e.sendingStatus === 'QUEUED' && e.sequenceStep >= 2);

  for (const target of candidates) {
    const lead = getLeadById(target.leadId);
    const blockedStatus =
      !lead ||
      ['REPLIED', 'INTERESTED', 'MEETING_BOOKED', 'CONVERTED', 'UNSUBSCRIBED', 'REJECTED'].includes(lead.outreachStatus);

    if (blockedStatus || !lead.email || isSuppressed(lead.email) || lead.emailVerificationStatus !== 'VALID') {
      upsertEmail({
        ...target,
        sendingStatus: isSuppressed(lead?.email) ? 'BLOCKED_SUPPRESSED' : 'CANCELLED',
        deliveryLog: {
          ...target.deliveryLog,
          cancelledReason: blockedStatus
            ? `Stopped automatically: lead status is ${lead?.outreachStatus || 'MISSING'}`
            : 'Stopped automatically: email suppressed or no longer VALID',
        },
      });
      cancelledCount += 1;
      continue;
    }

    // If not forced, only dispatch once scheduledFor timestamp has arrived
    if (!forceSendEmailId && target.scheduledFor && new Date(target.scheduledFor) > now) {
      continue;
    }

    const delivery = await deliverEmailTransport({ ...target, toEmail: lead.email });
    const updated = upsertEmail({
      ...target,
      toEmail: lead.email,
      sendingStatus: delivery.sendingStatus,
      sentAt: delivery.sendingStatus === 'FAILED' ? null : now.toISOString(),
      deliveryLog: delivery.deliveryLog,
    });
    if (delivery.sendingStatus !== 'FAILED') {
      updateLead(lead.id, {
        outreachStatus: target.sequenceStep === 2 ? 'FOLLOW_UP_1_SENT' : 'FOLLOW_UP_2_SENT',
      });
      logActivity(
        lead.id,
        'FOLLOW_UP_SENT',
        `Sent Follow-Up #${target.sequenceStep - 1} to ${lead.businessName} (${lead.email}) via ${delivery.sendingStatus}`,
        { emailId: target.id }
      );
      sent.push(updated);
    }
  }

  return { sent, cancelledCount };
}
