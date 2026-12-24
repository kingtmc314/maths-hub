import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { AlertCircle, Home } from "lucide-react";
import { useLocation } from "wouter";
import { useLanguage } from "@/contexts/LanguageContext";

export default function NotFound() {
  const [, setLocation] = useLocation();
  const { lang } = useLanguage();

  return (
    <div className="flex-1 min-h-0 w-full flex items-center justify-center bg-slate-50 p-4">
      <Card className="w-full max-w-md shadow-sm border border-slate-200 bg-white">
        <CardContent className="pt-8 pb-8 text-center">
          <div className="flex justify-center mb-4">
            <AlertCircle className="h-12 w-12 text-rose-500" />
          </div>
          <h1 className="text-3xl font-bold text-slate-900 mb-1">404</h1>
          <h2 className="text-base font-semibold text-slate-700 mb-3">
            {lang === "zh" ? "找不到頁面" : "Page Not Found"}
          </h2>
          <p className="text-sm text-slate-500 mb-6">
            {lang === "zh"
              ? "您尋找的分析頁面不存在，請返回主工作台。"
              : "The requested view does not exist. Return to the analytics studio."}
          </p>
          <Button
            onClick={() => setLocation("/")}
            className="bg-sky-600 hover:bg-sky-700 text-white px-5 py-2 rounded-lg"
          >
            <Home className="w-4 h-4 mr-2" />
            {lang === "zh" ? "返回分析工作台" : "Back to Studio"}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
