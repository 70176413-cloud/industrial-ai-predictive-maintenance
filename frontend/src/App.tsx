import { useEffect, useState } from "react";
import { Layout } from "./components/Layout";
import Landing from "./pages/Landing";
import Overview from "./pages/Overview";
import PredictFailure from "./pages/PredictFailure";
import FailureType from "./pages/FailureType";
import Torque from "./pages/Torque";
import ModelLab from "./pages/ModelLab";
import ClassificationAnalytics from "./pages/ClassificationAnalytics";
import RegressionAnalytics from "./pages/RegressionAnalytics";
import PcaAnalytics from "./pages/PcaAnalytics";
import Clusters from "./pages/Clusters";
import FeatureExplorer from "./pages/FeatureExplorer";
import DatasetExplorer from "./pages/DatasetExplorer";

const PAGES: Record<string, () => JSX.Element> = {
  overview: Overview, predict: PredictFailure, "failure-type": FailureType, torque: Torque, "model-lab": ModelLab,
  classification: ClassificationAnalytics, regression: RegressionAnalytics, pca: PcaAnalytics, clusters: Clusters,
  features: FeatureExplorer, dataset: DatasetExplorer,
};
const read = () => { const h = window.location.hash.replace(/^#\/?/, ""); return h === "" ? "intro" : h in PAGES ? h : "intro"; };

export default function App() {
  const [route, setRoute] = useState(read());
  useEffect(() => { const f = () => { setRoute(read()); window.scrollTo(0, 0); }; window.addEventListener("hashchange", f); return () => window.removeEventListener("hashchange", f); }, []);
  const go = (r: string) => { window.location.hash = r === "intro" ? "" : `/${r}`; };
  if (route === "intro") return <Landing enter={() => go("overview")} />;
  const Page = PAGES[route];
  return <Layout route={route} go={go}><Page /></Layout>;
}
