import express from 'express';
import bodyParser from 'body-parser';
import Parser from 'rss-parser';
import { resolve } from 'node:path';

import Schema from './schema.json';
import Manifest from './manifest.json';

type SchemaType = {
  [typeName: string]: {
    [fieldName: string]: { type: string; name: string };
  };
};

const TypedSchema = Schema as SchemaType;

const app = express();
const port = 9243;
const parser = new Parser();

app.use(bodyParser.json());

app.get('/', (req, res) => {
  res.send(Manifest);
});

app.get(`/logo`, (req, res) => {
  res.sendFile(resolve(__dirname, `logo.svg`));
});

app.post('/validate', (req, res) => {
  res.send({
    name: 'Default account',
  });
});

app.post('/api/v1/synchronizer/config', (req, res) => {
  res.send({
    filters: [
      {
        id: 'urls',
        title: 'Feed urls',
        type: 'inputsList',
        items: [{ id: 'url', type: 'text' }],
        optional: false,
      },
    ],
    types: [
      {
        id: 'post',
        name: 'Post',
      },
    ],
  });
});

app.post('/api/v1/synchronizer/schema', (req, res) => {
  const { types } = req.body as { types: string[] };
  res.send(
    types.reduce((result, type) => {
      result[type] = TypedSchema[type];
      return result;
    }, {} as any),
  );
});

app.post('/api/v1/synchronizer/filter/validate', (req, res) => {
  const { filter } = req.body;
  try {
    const urls = JSON.parse(filter.urls);
    if (urls.length === 0 || urls.every((item: any) => !item.url)) {
      res.status(400).send({ message: 'Please, provide at least one url' });
      return;
    }
    res.status(200).send();
  } catch (error) {
    res.status(400).send({ message: 'Failed to parse urls' });
    console.error('Failed to parse urls', filter);
  }
});

app.post('/api/v1/synchronizer/data', async (req, res) => {
  const { requestedType, filter } = req.body;

  if (requestedType === 'post') {
    console.log('- fetching', filter.urls);

    const urls = JSON.parse(filter.urls).map((item: any) => item.url);
    const items = [];

    for (const url of urls) {
      const feed = await parser.parseURL(url);
      items.push(
        ...feed.items.map((post) => ({
          id: post.guid,
          name: post.title,
          description: post.content,
          date: post.isoDate,
          link: post.link,
          feed: url,
        })),
      );
    }

    res.send({ items });
    return;
  }

  throw new Error(`Unknown type: ${requestedType}`);
});

app.listen(port, () => {
  console.log(`- 127.0.0.1:${port}`);
});
