import { Navigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import Notes from "./Notes";

const Index = () => {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="h-8 w-8 rounded-full border-2 border-primary border-t-transparent animate-spin" />
      </div>
    );
  }

  if (!user) return <Navigate to="/auth" replace />;
  return <Notes />;
};

export default Index;
