import Pedigree from "./Pedigree";
import PedigreeInfo from "./PedigreeInfo";
import { authService } from "@/services/api";

/** Quem não entrou vê a apresentação; quem entrou vê a ferramenta de pedigree. */
const PedigreeRoute = () => (authService.isAuthenticated() ? <Pedigree /> : <PedigreeInfo />);

export default PedigreeRoute;
