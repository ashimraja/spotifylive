import app from './index.js';

const port = Number(process.env.PORT) || 3000;
app.listen(port, () => {
  console.log(`Nocturne API on http://localhost:${port}`);
  if (!process.env.YOUTUBE_API_KEY) console.log('YOUTUBE_API_KEY is not set, so YouTube search is off.');
});
