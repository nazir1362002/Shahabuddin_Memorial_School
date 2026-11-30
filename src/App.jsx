import { Navigate, Route, Routes } from 'react-router-dom';
import PublicLayout from './layouts/PublicLayout.jsx';
import AdminLayout from './layouts/AdminLayout.jsx';
import ScrollMotion from './components/public/ScrollMotion.jsx';

import Home from './pages/public/Home.jsx';
import About from './pages/public/About.jsx';
import MissionVision from './pages/public/MissionVision.jsx';
import HeadteacherMessage from './pages/public/HeadteacherMessage.jsx';
import LeadershipMessage from './pages/public/LeadershipMessage.jsx';
import Academics from './pages/public/Academics.jsx';
import Teachers from './pages/public/Teachers.jsx';
import LeadershipManager from './pages/admin/LeadershipManager.jsx';
import Notices from './pages/public/Notices.jsx';
import NoticeDetail from './pages/public/NoticeDetail.jsx';
import NewsEvents from './pages/public/NewsEvents.jsx';
import NewsDetail from './pages/public/NewsDetail.jsx';
import SchoolStatisticsManager from './pages/admin/SchoolStatisticsManager.jsx';
import Gallery from './pages/public/Gallery.jsx';
import GalleryAlbum from './pages/public/GalleryAlbum.jsx';
import Admission from './pages/public/Admission.jsx';
import Results from './pages/public/Results.jsx';
import Downloads from './pages/public/Downloads.jsx';
import Contact from './pages/public/Contact.jsx';
import NotFound from './pages/public/NotFound.jsx';

import Login from './pages/admin/Login.jsx';
import Dashboard from './pages/admin/Dashboard.jsx';
import NoticesManager from './pages/admin/NoticesManager.jsx';
import TeachersManager from './pages/admin/TeachersManager.jsx';
import NewsEventsManager from './pages/admin/NewsEventsManager.jsx';
import GalleryManager from './pages/admin/GalleryManager.jsx';
import AcademicManager from './pages/admin/AcademicManager.jsx';
import EnquiriesManager from './pages/admin/EnquiriesManager.jsx';
import ResultsManager from './pages/admin/ResultsManager.jsx';
import DownloadsManager from './pages/admin/DownloadsManager.jsx';
import BilingualContentManager from './pages/admin/BilingualContentManager.jsx';
import SiteSettings from './pages/admin/SiteSettings.jsx';
import ActivityLogs from './pages/admin/ActivityLogs.jsx';
import AdminUsers from './pages/admin/AdminUsers.jsx';

// Route table. Public routes use clean, readable URLs (NFR-011).
// Admin routes live under /admin/* and share the protected-looking AdminLayout.
export default function App() {
  return (
    <>
      <ScrollMotion />
      <Routes>
        <Route element={<PublicLayout />}>
          <Route index element={<Home />} />
          <Route path="about" element={<About />} />
          <Route path="about/mission-vision" element={<MissionVision />} />
          <Route path="about/headteacher-message" element={<HeadteacherMessage />} />
          <Route path="leadership/:id" element={<LeadershipMessage />} />
          <Route path="academics" element={<Academics />} />
          <Route path="academics/:sectionId" element={<Academics />} />
          <Route path="teachers" element={<Teachers />} />
          <Route path="notices" element={<Notices />} />
          <Route path="notices/:id" element={<NoticeDetail />} />
          <Route path="news" element={<NewsEvents />} />
          <Route path="news/:kind/:id" element={<NewsDetail />} />

          <Route path="gallery" element={<Gallery />} />
          <Route path="gallery/:albumId" element={<GalleryAlbum />} />
          <Route path="admission" element={<Admission />} />
          <Route path="results" element={<Results />} />
          <Route path="downloads" element={<Downloads />} />
          <Route path="contact" element={<Contact />} />
          <Route path="*" element={<NotFound />} />
        </Route>

        <Route path="admin/login" element={<Login />} />
        <Route path="admin" element={<AdminLayout />}>
          <Route index element={<Dashboard />} />
          <Route path="notices" element={<NoticesManager />} />
          <Route path="news" element={<NewsEventsManager />} />
          <Route path="teachers" element={<TeachersManager />} />
          <Route path="leadership" element={<LeadershipManager />} />
          <Route path="statistics" element={<SchoolStatisticsManager />} />

          <Route path="gallery" element={<GalleryManager />} />
          <Route path="academics" element={<AcademicManager />} />
          <Route path="bilingual-content" element={<BilingualContentManager />} />
          <Route path="admission-enquiries" element={<EnquiriesManager />} />
          <Route path="results" element={<ResultsManager />} />
          <Route path="downloads" element={<DownloadsManager />} />
          <Route path="users" element={<AdminUsers />} />
          <Route path="settings" element={<SiteSettings />} />
          <Route path="activity-logs" element={<ActivityLogs />} />
          <Route path="*" element={<Navigate to="/admin" replace />} />
        </Route>
      </Routes>
    </>
  );
}
