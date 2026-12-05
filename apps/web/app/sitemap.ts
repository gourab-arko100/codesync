import type {MetadataRoute} from 'next';
import {siteOrigin} from '../lib/site-origin';

export default function sitemap():MetadataRoute.Sitemap {
  const origin=siteOrigin();
  return ['/', '/guide', '/about', '/privacy', '/terms'].map(path=>({url:new URL(path,origin).href}));
}
