// src/router.tsx
import { createBrowserRouter } from "react-router";
import Home from "./pages/App";
import Galeria from "./pages/showImage";
import MarvelPage from "./pages/marvelPage";

export const router = createBrowserRouter([
  {
    path: "/",
    element: <Home />,
  },
  {
    path: "/galeria",
    element: <Galeria />,
  },
  {
    path:"/Marvel Page",
    element: <MarvelPage />,
  },
  {
    path: "*",
    element: <div>Página não encontrada</div>,  
  }
]);