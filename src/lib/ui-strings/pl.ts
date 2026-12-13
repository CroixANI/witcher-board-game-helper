// Словарь интерфейса: польский. Разделы с правилами, FAQ и мастерами остаются русскими —
// ссылки на них получают RU-пометку (`ruMark.*`). См. src/lib/ui-locale.ts.
import type { UiDictionary } from '../ui-locale';

export const pl: UiDictionary = {
  textLang: 'pl',
  strings: {
    'site.name': 'Wiedźmin: pomocnik',
    'site.shortName': 'Wiedźmin',
    'site.description': 'Fanowski pomocnik do gry planszowej „Wiedźmin: Stary Świat”.',
    'shell.skipLink': 'Przejdź do treści',
    'shell.navLabel': 'Główne sekcje',
    'shell.localeLabel': 'Język interfejsu',
    'shell.themeLabel': 'Motyw',
    'theme.system': 'Systemowy',
    'theme.light': 'Jasny',
    'theme.dark': 'Ciemny',
    'nav.setup': 'Przygotowanie',
    'nav.turn': 'Tura',
    'nav.reference': 'Kompendium',
    'nav.faq': 'FAQ',
    'footer.disclaimer':
      'Fanowski projekt niekomercyjny. „Wiedźmin: Stary Świat” © CD PROJEKT RED, Go On Board; ' +
      'wydanie rosyjskie — GaGa Games. Teksty to omówienie zasad własnymi słowami, ' +
      'ilustracje — własne schematy. Numery stron według instrukcji z rosyjskiego wydania.',
    'footer.board': 'Plansza',
    'footer.about': 'O projekcie',
    'offline.ready': 'Działa offline ✓',
    'offline.offline': 'Działa offline ✓ · brak sieci',
    'ruMark.badge': 'RU',
    'ruMark.label': '(sekcja po rosyjsku)',
    'ruMark.pageNote': 'Ta sekcja jest dostępna tylko w języku rosyjskim.',
    'notFound.heading': 'Nie znaleziono strony',
    'notFound.message': 'Ta strona nie istnieje.',
    'notFound.home': 'Wróć na stronę główną',
    'home.heading': 'Wiedźmin: Stary Świat',
    'home.lead':
      'Pomocnik przy stole: przygotowanie gry, tura faza po fazie i odpowiedzi na pytania.',
    'home.setup.title': 'Przygotowanie',
    'home.setup.hint': 'Rozkładanie planszy i elementów krok po kroku',
    'home.turn.title': 'Moja tura',
    'home.turn.hint': 'Podpowiedzi do faz I–III i walki',
    'home.notMyTurn.title': 'Nie moja tura',
    'home.notMyTurn.hint': 'Co może się przydać, gdy grają inni',
    'home.more': 'Więcej:',
    'home.more.board': 'Plansza',
    'home.more.reference': 'Kompendium',
    'home.more.rules': 'Zasady',
    'home.more.faq': 'FAQ',
  },
};
