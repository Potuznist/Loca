import { createBrowserRouter, Outlet, useLocation } from "react-router";
import NowPlaying from "./NowPlaying";
import ProtectedRoute from "./components/ProtectedRoute";
import PublicOnlyRoute from "./components/PublicOnlyRoute";
import { lazy, Suspense, type ReactNode } from 'react';

const Register = lazy(() => import("./Register"));
const Login = lazy(() => import("./Login"));
const Home = lazy(() => import("./Home"));
const Search = lazy(() => import("./Search"));
const Library = lazy(() => import("./Library"));
const Profile = lazy(() => import("./Profile"));
const SyncRoom = lazy(() => import("./SyncRoom"));
const LikedSongs = lazy(() => import("./LikedSongs"));
const Album = lazy(() => import("./Album"));
const Settings = lazy(() => import("./Settings"));
const Notifications = lazy(() => import("./Notifications"));
const LocalNews = lazy(() => import("./LocalNews"));
const MoodCalmEvening = lazy(() => import("./MoodCalmEvening"));
const MoodStudy = lazy(() => import("./MoodStudy"));
const MoodRoad = lazy(() => import("./MoodRoad"));
const MoodWorkout = lazy(() => import("./MoodWorkout"));
const MoodParty = lazy(() => import("./MoodParty"));
const MoodMelancholy = lazy(() => import("./MoodMelancholy"));
const LibraryPlaylists = lazy(() => import("./LibraryPlaylists"));
const LibraryAlbums = lazy(() => import("./LibraryAlbums"));
const LibraryLikedSongs = lazy(() => import("./LibraryLikedSongs"));
const MyMemories = lazy(() => import("./MyMemories"));
const ListenerMemories = lazy(() => import("./ListenerMemories"));
const Playlists = lazy(() => import("./Playlists"));
const PlaylistDetail = lazy(() => import("./PlaylistDetail"));
const AddToPlaylist = lazy(() => import("./AddToPlaylist"));
const EditProfile = lazy(() => import("./EditProfile"));
const ChangeLanguage = lazy(() => import("./ChangeLanguage"));
const ChangePassword = lazy(() => import("./ChangePassword"));
const ConnectedDevices = lazy(() => import("./ConnectedDevices"));
const Languages = lazy(() => import("./Languages"));
const ArtistsMap = lazy(() => import("./ArtistsMap"));
const LocalArtistsFeed = lazy(() => import("./LocalArtistsFeed"));
const UploadTrack = lazy(() => import("./UploadTrack"));
const MyTracks = lazy(() => import("./MyTracks"));
const NotFound = lazy(() => import("./NotFound"));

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

function ProtectedLayout() {
  const location = useLocation();
  const showPlayer = location.pathname !== '/now-playing' && location.pathname !== '/artists-map' && location.pathname !== '/feed';

  return (
    <>
      <Outlet />
      {/* Міні-плеєр закріплений над нижньою навігацією (fixed bottom-20) — резервуємо місце,
          щоб він не перекривав кнопки та контент унизу сторінок */}
      {showPlayer ? <div aria-hidden="true" className="h-40" /> : null}
      {showPlayer ? <NowPlaying /> : null}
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
        path: "/mood/calm-evening",
        ...privateRoute(MoodCalmEvening),
      },
      {
        path: "/mood/study",
        ...privateRoute(MoodStudy),
      },
      {
        path: "/mood/road",
        ...privateRoute(MoodRoad),
      },
      {
        path: "/mood/workout",
        ...privateRoute(MoodWorkout),
      },
      {
        path: "/mood/party",
        ...privateRoute(MoodParty),
      },
      {
        path: "/mood/melancholy",
        ...privateRoute(MoodMelancholy),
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