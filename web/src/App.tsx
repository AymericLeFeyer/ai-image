import { Route, Routes } from 'react-router';
import { Layout } from '@/components/Layout';
import { ControlPage } from '@/pages/Control';
import { StudioPage } from '@/pages/Studio';
import { GalleryPage } from '@/pages/Gallery';

export function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<ControlPage />} />
        <Route path="studio" element={<StudioPage />} />
        <Route path="galerie" element={<GalleryPage />} />
        <Route path="*" element={<div className="label">Page introuvable</div>} />
      </Route>
    </Routes>
  );
}
