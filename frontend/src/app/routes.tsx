import { createBrowserRouter, Navigate, Outlet, useLocation, type RouteObject } from "react-router";
import ProtectedRoute from "@/components/ProtectedRoute";
import PublicOnlyRoute from "@/components/PublicOnlyRoute";
import { lazy, Suspense, type ReactNode } from 'react';

// Плеєр (framer-motion, Radix-діалоги) — окремим чанком, щоб не важчав перший екран, зокрема логін
const NowPlaying = lazy(() => import("@/pages/player/NowPlaying"));
const Register = lazy(() => import("@/pages/auth/Register"));
const Login = lazy(() => import("@/pages/auth/Login"));
const Home = lazy(() => import("@/pages/home/Home"));
const Search = lazy(() => import("@/pages/home/Search"));
const Library = lazy(() => import("@/pages/library/Library"));
const Profile = lazy(() => import("@/pages/profile/Profile"));
const SyncRoom = lazy(() => import("@/pages/player/SyncRoom"));
const LikedSongs = lazy(() => import("@/pages/library/LikedSongs"));
const Album = lazy(() => import("@/pages/library/Album"));
const Settings = lazy(() => import("@/pages/profile/Settings"));
const Notifications = lazy(() => import("@/pages/profile/Notifications"));
const LocalNews = lazy(() => import("@/pages/home/LocalNews"));
const MoodPage = lazy(() => import("@/pages/mood/MoodPage"));
const LibraryPlaylists = lazy(() => import("@/pages/library/LibraryPlaylists"));
const LibraryAlbums = lazy(() => import("@/pages/library/LibraryAlbums"));
const MyMemories = lazy(() => import("@/pages/memories/MyMemories"));
const ListenerMemories = lazy(() => import("@/pages/memories/ListenerMemories"));
const PlaylistDetail = lazy(() => import("@/pages/library/PlaylistDetail"));
const AddToPlaylist = lazy(() => import("@/pages/library/AddToPlaylist"));
const EditProfile = lazy(() => import("@/pages/profile/EditProfile"));
const ChangePassword = lazy(() => import("@/pages/profile/ChangePassword"));
const ConnectedDevices = lazy(() => import("@/pages/profile/ConnectedDevices"));
const Languages = lazy(() => import("@/pages/profile/Languages"));
const ArtistsMap = lazy(() => import("@/pages/artists/ArtistsMap"));
const LocalArtistsFeed = lazy(() => import("@/pages/home/LocalArtistsFeed"));
const UploadTrack = lazy(() => import("@/pages/artists/UploadTrack"));
const MyTracks = lazy(() => import("@/pages/artists/MyTracks"));
const NotFound = lazy(() => import("@/pages/NotFound"));

/** Сторінки вантажаться окремими чанками — показуємо спінер, поки чанк завантажується */
function PageFallback() {
  return (
    <div className="min-h-screen bg-[#0a0a0a] flex items-center justify-center">
      <div className="w-8 h-8 border-4 border-purple-500 border-t-transparent rounded-full animate-spin" />
    </div>
  );
}

const withSuspense = (node: ReactNode) => <Suspense fallback={<PageFallback />}>{node}</Suspense>;

function PublicLayout() {
  return (
    <Outlet />
  );
}

/** Сторінки з нижньою навігацією (fixed, h-20) — на них міні-плеєр стоїть над нею */
const BOTTOM_NAV_PATHS = new Set(['/home', '/search', '/library', '/profile']);
const HIDDEN_PLAYER_PATHS = new Set(['/now-playing', '/artists-map', '/feed']);

function ProtectedLayout() {
  const location = useLocation();
  const showPlayer = !HIDDEN_PLAYER_PATHS.has(location.pathname);
  const hasBottomNav = BOTTOM_NAV_PATHS.has(location.pathname);

  return (
    <>
      <Outlet />
      {/* Міні-плеєр fixed — резервуємо під ним місце, щоб він не перекривав кнопки та контент
          унизу сторінок. З навігацією плеєр вище (bottom-20), тож і відступ більший */}
      {showPlayer ? <div aria-hidden="true" className={`${hasBottomNav ? 'h-40' : 'h-32'} bg-[#0a0a0a]`} /> : null}
      {showPlayer ? (
        <Suspense fallback={null}>
          <NowPlaying hasBottomNav={hasBottomNav} />
        </Suspense>
      ) : null}
    </>
  );
}

const privateRoute = (Component: React.ComponentType) => ({
  element: (
    <ProtectedRoute>
      {withSuspense(<Component />)}
    </ProtectedRoute>
  ),
});

const publicRoute = (Component: React.ComponentType) => ({
  element: (
    <PublicOnlyRoute>
      {withSuspense(<Component />)}
    </PublicOnlyRoute>
  ),
});

export const routes: RouteObject[] = [
  {
    element: <PublicLayout />,
    children: [
      {
        path: "/",
        ...publicRoute(Register),
      },
      {
        path: "/login",
        ...publicRoute(Login),
      },
    ],
  },
  {
    element: <ProtectedLayout />,
    children: [
      {
        path: "/home",
        ...privateRoute(Home),
      },
      {
        path: "/search",
        ...privateRoute(Search),
      },
      {
        path: "/library",
        ...privateRoute(Library),
      },
      {
        path: "/profile",
        ...privateRoute(Profile),
      },
      {
        path: "/now-playing",
        ...privateRoute(NowPlaying),
      },
      {
        path: "/sync-room",
        ...privateRoute(SyncRoom),
      },
      {
        path: "/library/albums/:albumId",
        ...privateRoute(Album),
      },
      {
        path: "/settings",
        ...privateRoute(Settings),
      },
      {
        path: "/notifications",
        ...privateRoute(Notifications),
      },
      {
        path: "/local-news",
        ...privateRoute(LocalNews),
      },
      {
        path: "/mood/:slug",
        ...privateRoute(MoodPage),
      },
      {
        path: "/library/playlists",
        ...privateRoute(LibraryPlaylists),
      },
      {
        path: "/library/albums",
        ...privateRoute(LibraryAlbums),
      },
      {
        path: "/library/liked-songs",
        ...privateRoute(LikedSongs),
      },
      {
        path: "/my-memories",
        ...privateRoute(MyMemories),
      },
      {
        path: "/memories",
        ...privateRoute(ListenerMemories),
      },
      {
        path: "/playlist/:id",
        ...privateRoute(PlaylistDetail),
      },
      {
        path: "/add-to-playlist",
        ...privateRoute(AddToPlaylist),
      },
      {
        path: "/edit-profile",
        ...privateRoute(EditProfile),
      },
      {
        path: "/change-password",
        ...privateRoute(ChangePassword),
      },
      {
        path: "/connected-devices",
        ...privateRoute(ConnectedDevices),
      },
      {
        path: "/languages",
        ...privateRoute(Languages),
      },
      {
        path: "/artists-map",
        ...privateRoute(ArtistsMap),
      },
      {
        path: "/feed",
        ...privateRoute(LocalArtistsFeed),
      },
      {
        path: "/upload",
        ...privateRoute(UploadTrack),
      },
      {
        path: "/my-tracks",
        ...privateRoute(MyTracks),
      },
      // Старі адреси дубльованих сторінок — ведуть на канонічні
      { path: "/liked-songs", element: <Navigate to="/library/liked-songs" replace /> },
      { path: "/album", element: <Navigate to="/library/albums" replace /> },
      { path: "/listener-memories", element: <Navigate to="/memories" replace /> },
      { path: "/playlists", element: <Navigate to="/library/playlists" replace /> },
      { path: "/change-language", element: <Navigate to="/languages" replace /> },
    ],
  },
  {
    path: "*",
    element: withSuspense(<NotFound />),
  },
];

export const router = createBrowserRouter(routes);