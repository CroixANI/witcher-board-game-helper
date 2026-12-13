// Словарь интерфейса: русский (язык SSR и фолбэк без JS). См. src/lib/ui-locale.ts.
import type { UiDictionary } from '../ui-locale';

export const ru: UiDictionary = {
  textLang: 'ru',
  strings: {
    'site.name': 'Ведьмак: помощник',
    'site.shortName': 'Ведьмак',
    'site.description': 'Фанатский помощник для настольной игры «Ведьмак: Старый мир».',
    'shell.skipLink': 'К содержимому',
    'shell.navLabel': 'Основные разделы',
    'shell.localeLabel': 'Язык интерфейса',
    'shell.themeLabel': 'Тема',
    'theme.system': 'Системная',
    'theme.light': 'Светлая',
    'theme.dark': 'Тёмная',
    'nav.setup': 'Подготовка',
    'nav.turn': 'Ход',
    'nav.reference': 'Справка',
    'nav.faq': 'FAQ',
    'footer.disclaimer':
      'Фанатский некоммерческий проект. «Ведьмак: Старый мир» © CD PROJEKT RED, Go On Board; ' +
      'русское издание — GaGa Games. Тексты — пересказ правил, иллюстрации — собственные схемы. ' +
      'Номера страниц — по книге правил из коробки.',
    'footer.board': 'Поле',
    'footer.about': 'О проекте',
    'offline.ready': 'Работает offline ✓',
    'offline.offline': 'Работает offline ✓ · без сети',
    'ruMark.badge': 'RU',
    'ruMark.label': '(раздел на русском)',
    'ruMark.pageNote': 'Этот раздел доступен только на русском языке.',
    'notFound.heading': 'Страница не найдена',
    'notFound.message': 'Такой страницы нет.',
    'notFound.home': 'На главную',
    'home.heading': 'Ведьмак: Старый мир',
    'home.lead': 'Помощник за игровым столом: подготовка, ход по фазам и ответы на вопросы.',
    'home.setup.title': 'Подготовка',
    'home.setup.hint': 'Раскладка поля и компонентов по шагам',
    'home.turn.title': 'Мой ход',
    'home.turn.hint': 'Фазы I–III и битва с подсказками',
    'home.notMyTurn.title': 'Не мой ход',
    'home.notMyTurn.hint': 'Что может понадобиться, пока ходят другие',
    'home.more': 'Ещё:',
    'home.more.board': 'Поле',
    'home.more.reference': 'Справочник',
    'home.more.rules': 'Правила',
    'home.more.faq': 'FAQ',
  },
};
