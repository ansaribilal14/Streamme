// src/routes/home.ts
// Home page data - aggregates trending, continue watching, favorites, recently added
//
// All external calls (TMDB) are wrapped in try/catch so the endpoint
// never returns 500 just because TMDB is unreachable. If TMDB fails,
// the home feed falls back to history + favorites only.
import type { FastifyInstance } from 'fastify';
import { getTrending, posterUrl, backdropUrl, TmdbSearchResult } from '../services/tmdb.js';
import { getHistory } from '../db/history.js';
import { getFavorites } from '../db/favorites.js';
import { logger, pushLogBuffer } from '../services/logger.js';

export async function homeRoutes(app: FastifyInstance) {
  app.get('/home', async () => {
    // Each TMDB call is wrapped in allSettled so one failure doesn't kill the whole feed.
    const [trendingMoviesR, trendingShowsR, historyR, favoritesR] = await Promise.allSettled([
      getTrending('movie', 'week'),
      getTrending('tv', 'week'),
      Promise.resolve(getHistory(20)),
      Promise.resolve(getFavorites('recent')),
    ]);

    const trendingMovies: TmdbSearchResult[] = trendingMoviesR.status === 'fulfilled' ? trendingMoviesR.value : [];
    const trendingShows: TmdbSearchResult[] = trendingShowsR.status === 'fulfilled' ? trendingShowsR.value : [];
    const history = historyR.status === 'fulfilled' ? historyR.value : [];
    const favorites = favoritesR.status === 'fulfilled' ? favoritesR.value : [];

    if (trendingMoviesR.status === 'rejected') {
      logger.warn({ err: trendingMoviesR.reason?.message }, 'TMDB trending movies failed - serving empty feed');
      pushLogBuffer('warn', `TMDB trending movies failed: ${trendingMoviesR.reason?.message || 'unknown'}`);
    }
    if (trendingShowsR.status === 'rejected') {
      logger.warn({ err: trendingShowsR.reason?.message }, 'TMDB trending shows failed - serving empty feed');
    }

    const heroPool = trendingMovies.slice(0, 5).map((m) => ({
      tmdb_id: String(m.id),
      title: m.title || 'Untitled',
      type: 'movie' as const,
      year: m.release_date ? new Date(m.release_date).getFullYear() : undefined,
      overview: m.overview,
      poster_url: posterUrl(m.poster_path),
      backdrop_url: backdropUrl(m.backdrop_path),
      rating: m.vote_average,
    }));

    const trendingList = trendingMovies.slice(0, 20).map((m) => ({
      tmdb_id: String(m.id),
      title: m.title || 'Untitled',
      type: 'movie' as const,
      year: m.release_date ? new Date(m.release_date).getFullYear() : undefined,
      poster_url: posterUrl(m.poster_path),
      rating: m.vote_average,
      overview: m.overview,
    }));

    const trendingShowsList = trendingShows.slice(0, 20).map((m) => ({
      tmdb_id: String(m.id),
      title: m.name || 'Untitled',
      type: 'show' as const,
      year: m.first_air_date ? new Date(m.first_air_date).getFullYear() : undefined,
      poster_url: posterUrl(m.poster_path),
      rating: m.vote_average,
      overview: m.overview,
    }));

    return {
      hero: heroPool,
      continue_watching: history.map((h) => ({
        tmdb_id: h.tmdb_id,
        title: h.title,
        type: h.type,
        poster_url: h.poster_url,
        season: h.season,
        episode: h.episode,
        position_seconds: h.position_seconds,
        duration_seconds: h.duration_seconds,
        watched_at: h.watched_at,
      })),
      trending: trendingList,
      trending_shows: trendingShowsList,
      recently_added: [...trendingMovies, ...trendingShows]
        .sort((a, b) => (b.release_date || b.first_air_date || '').localeCompare(a.release_date || a.first_air_date || ''))
        .slice(0, 20)
        .map((m) => ({
          tmdb_id: String(m.id),
          title: m.title || m.name || 'Untitled',
          type: (m.title ? 'movie' : 'show') as 'movie' | 'show',
          year: m.release_date ? new Date(m.release_date).getFullYear() : m.first_air_date ? new Date(m.first_air_date).getFullYear() : undefined,
          poster_url: posterUrl(m.poster_path),
          rating: m.vote_average,
        })),
      favorites: favorites.map((f) => ({
        tmdb_id: f.tmdb_id,
        title: f.title,
        type: f.type,
        poster_url: f.poster_url,
        year: f.year,
        rating: f.rating,
      })),
    };
  });
}
