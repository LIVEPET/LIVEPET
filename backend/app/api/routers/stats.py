from fastapi import APIRouter, Depends
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app.api.deps import get_db
from app.clinica.servico import so_aprovadas
from app.models.clinic import Clinic
from app.models.lineage import Lineage
from app.models.pet import Pet
from app.models.user import User
from app.models.vaccine import Vaccine

router = APIRouter(tags=["Estatísticas"])


@router.get("/stats", summary="Consultar estatísticas públicas")
def get_stats(db: Session = Depends(get_db)):
    return {
        "tutores": int(db.query(func.count(User.id)).scalar()),
        "pets": int(db.query(func.count(Pet.id)).scalar()),
        "vacinas": int(db.query(func.count(Vaccine.id)).scalar()),
        "clinicas": int(so_aprovadas(db.query(func.count(Clinic.id))).scalar()),
        # Pets com pai ou mãe confirmado pelo tutor desse ascendente.
        "pedigrees": int(
            db.query(func.count(Lineage.id))
            .filter(
                Lineage.status_verificacao == "aprovado",
                # Se o pai e a mãe foram apagados, não há mais vínculo a contar.
                or_(Lineage.pai_pet_id.isnot(None), Lineage.mae_pet_id.isnot(None)),
            )
            .scalar()
        ),
    }
