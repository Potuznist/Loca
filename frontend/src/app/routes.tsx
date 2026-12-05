import { createBrowserRouter, Outlet, useLocation } from "react-router";
import NowPlaying from "@/pages/player/NowPlaying";
import ProtectedRoute from "@/components/ProtectedRoute";
import PublicOnlyRoute from "@/components/PublicOnlyRoute";
import { lazy, Suspense, type ReactNode } from 'react';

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
const LibraryLikedSongs = lazy(() => import("@/pages/library/LibraryLikedSongs"));
const MyMemories = lazy(() => import("@/pages/memories/MyMemories"));
const ListenerMemories = lazy(() => import("@/pages/memories/ListenerMemories"));
const Playlists = lazy(() => import("@/pages/library/Playlists"));
const PlaylistDetail = lazy(() => import("@/pages/library/PlaylistDetail"));
const AddToPlaylist = lazy(() => import("@/pages/library/AddToPlaylist"));
const EditProfile = lazy(() => import("@/pages/profile/EditProfile"));
const ChangeLanguage = lazy(() => import("@/pages/profile/ChangeLanguage"));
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
      {showPlayer ? <NowPlaying hasBottomNav={hasBottomNav} /> : null}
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

export const router = createBrowserRouter([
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
        path: "/liked-songs",
        ...privateRoute(LikedSongs),
      },
      {
        path: "/album",
        ...privateRoute(Album),
      },
      {
        path: "/library/albums/:albumName",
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
        ...privateRoute(LibraryLikedSongs),
      },
      {
        path: "/my-memories",
        ...privateRoute(MyMemories),
      },
      {
        path: "/listener-memories",
        ...privateRoute(ListenerMemories),
      },
      {
        path: "/memories",
        ...privateRoute(ListenerMemories),
      },
      {
        path: "/playlists",
        ...privateRoute(Playlists),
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
        path: "/change-language",
        ...privateRoute(ChangeLanguage),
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
    ],
  },
  {
    path: "*",
    element: withSuspense(<NotFound />),
  },
]);