import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import Index from "./pages/Index.tsx";
import Match from "./pages/Match.tsx";
import About from "./pages/About.tsx";
import AboutData from "./pages/AboutData.tsx";
import NotFound from "./pages/NotFound.tsx";
import OnboardingModal from "./components/OnboardingModal";
import { ProfileProvider } from "@/context/ProfileContext";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <ProfileProvider>
          <OnboardingModal />
          <Routes>
            <Route path="/" element={<Index />} />
            <Route path="/match" element={<Match />} />
            <Route path="/about" element={<About />} />
            <Route path="/about-data" element={<AboutData />} />
            {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
            <Route path="*" element={<NotFound />} />
          </Routes>
        </ProfileProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
