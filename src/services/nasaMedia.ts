export interface NasaMediaItem {
  nasaId: string;
  title: string;
  imageUrl: string;
  center: string;
  dateCreated: string;
  description: string;
}

const sessionCache = new Map<string, NasaMediaItem | null>();
const inflightRequests = new Map<string, Promise<NasaMediaItem | null>>();

export async function fetchNasaImage(query: string): Promise<NasaMediaItem | null> {
  const key = query.trim().toLowerCase();
  if (!key) return null;

  if (sessionCache.has(key)) {
    return sessionCache.get(key) ?? null;
  }

  const existingInflight = inflightRequests.get(key);
  if (existingInflight) {
    return existingInflight;
  }

  const promise = (async (): Promise<NasaMediaItem | null> => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000);

    try {
      const url = `https://images-api.nasa.gov/search?q=${encodeURIComponent(query)}&media_type=image`;
      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok) {
        return null;
      }

      const json = (await res.json()) as {
        collection?: {
          items?: Array<{
            data?: Array<{
              nasa_id?: string;
              title?: string;
              center?: string;
              date_created?: string;
              description?: string;
            }>;
            links?: Array<{
              href?: string;
              rel?: string;
              render?: string;
            }>;
          }>;
        };
      };

      const items = json.collection?.items ?? [];
      for (const item of items) {
        const meta = item.data?.[0];
        const previewLink = item.links?.find((l) => l.href && (l.rel === 'preview' || l.render === 'image'));
        if (meta && previewLink?.href) {
          const result: NasaMediaItem = {
            nasaId: meta.nasa_id ?? key,
            title: meta.title ?? query,
            imageUrl: previewLink.href.replace(/^http:\/\//i, 'https://'),
            center: meta.center ?? 'NASA Archive',
            dateCreated: meta.date_created ? meta.date_created.slice(0, 10) : '',
            description: meta.description ?? '',
          };
          sessionCache.set(key, result);
          return result;
        }
      }

      return null;
    } catch {
      return null;
    } finally {
      clearTimeout(timeoutId);
      inflightRequests.delete(key);
    }
  })();

  inflightRequests.set(key, promise);
  return promise;
}

// Send recognised topics only, never the user's full message.
export function imageTopic(question: string) {
  if (/\b(no images?|without images?|text only|no photos?)\b/i.test(question)) return;
  const named = question.match(/\b(M87|Sagittarius A|Andromeda|Milky Way|Orion Nebula|Carina Nebula|Pillars of Creation|Crab Nebula|James Webb Space Telescope|Hubble Space Telescope|International Space Station|Apollo \d+)\b/i);
  if (named) return named[0];
  const subject = question.match(/\b(black hole|neutron star|supernova|quasar|pulsar|solar eclipse|lunar eclipse|solar flare|aurora|comet|asteroid)s?\b/i);
  if (subject) return subject[1].toLowerCase();
  return question.match(/\b(mercury|venus|earth|mars|jupiter|saturn|uranus|neptune|pluto|titan|europa|moon|sun|nebula|galaxy|solar system)\b/i)?.[0];
}
