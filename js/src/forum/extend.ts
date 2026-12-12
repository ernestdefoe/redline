import Extend from 'flarum/common/extenders';
import Item from './models/Item';
import ItemCreatedNotification from './components/ItemCreatedNotification';

/* The declarative half of the forum: the model, the page (a lazy chunk, fetched when opened) and the notification. */
export default [
  new Extend.Store().add('redline-items', Item),
  new Extend.Routes().add('ernestdefoe-redline.items', '/items', () => import('./components/ItemsPage')),
  new Extend.Notification().add('redlineItemCreated', ItemCreatedNotification),
];
