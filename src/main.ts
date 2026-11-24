import { createPinia } from 'pinia';
import { createApp } from 'vue';
import App from '@/App.vue';
import '@/assets/main.css';
import router from '@/router';
import { logger } from '@/utils/logger';

logger.info('AgencyOS initializing...');

const app = createApp(App);
app.use(createPinia());
app.use(router);

app.mount('#app');
logger.info('AgencyOS mounted.');
