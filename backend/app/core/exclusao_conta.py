"""Exclusão da conta do tutor: tudo numa transação só, ou nada.

Apaga a conta, os pets e tudo que depende deles. O que a clínica registrou nas tabelas dela
(atendimentos, com os dados que ela mesma digitou) fica com a clínica; só o elo com o pet some.
Os vínculos entre tutor e clínica terminam junto com os pets.
Os apagamentos são explícitos: o SQLite dos testes e do desenvolvimento não aplica ON DELETE.
"""
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.models.clinic_appointment import ClinicAppointment
from app.models.clinic_link_request import ClinicPetLinkRequest
from app.models.lineage import Lineage
from app.models.lineage_request import LineageRequest
from app.models.marketplace_listing import MarketplaceListing
from app.models.pet import Pet
from app.models.pet_swipe import PetSwipe
from app.models.testimonial import Testimonial
from app.models.user import User
from app.models.user_photo import UserPhoto


def excluir_conta(db: Session, user_id: int) -> bool:
    """Apaga a conta e os dados dela. Devolve False se a conta já não existe.

    Quem chama decide o que fazer com erro: aqui nada é gravado se algum passo falhar (rollback).
    """
    try:
        # Trava a linha: duas exclusões ao mesmo tempo valem uma só.
        user = db.query(User).filter(User.id == user_id).with_for_update().first()
        if user is None:
            db.rollback()
            return False

        # Trava também os pets: uma clínica que peça vínculo no meio da exclusão espera o fim dela.
        pet_ids = [
            linha[0]
            for linha in db.query(Pet.id).filter(Pet.user_id == user_id).with_for_update().all()
        ]

        # Tabelas da clínica: fica o que a clínica registrou; só some o elo com o pet.
        if pet_ids:
            db.query(ClinicAppointment).filter(ClinicAppointment.pet_id.in_(pet_ids)).update(
                {ClinicAppointment.pet_id: None}, synchronize_session=False
            )
            # O pedido de vínculo só existe para um pet que existe: termina com ele.
            db.query(ClinicPetLinkRequest).filter(ClinicPetLinkRequest.pet_id.in_(pet_ids)).delete(
                synchronize_session=False
            )
            # Anúncio de outro tutor que apontava para um pet daqui perde só o elo.
            db.query(MarketplaceListing).filter(MarketplaceListing.pet_id.in_(pet_ids)).update(
                {MarketplaceListing.pet_id: None}, synchronize_session=False
            )
            # Pedigree de outro pet que apontava para um pet daqui perde só o elo (os nomes digitados ficam).
            db.query(Lineage).filter(Lineage.pai_pet_id.in_(pet_ids)).update(
                {Lineage.pai_pet_id: None}, synchronize_session=False
            )
            db.query(Lineage).filter(Lineage.mae_pet_id.in_(pet_ids)).update(
                {Lineage.mae_pet_id: None}, synchronize_session=False
            )
            db.query(PetSwipe).filter(
                or_(PetSwipe.pet_origem_id.in_(pet_ids), PetSwipe.pet_destino_id.in_(pet_ids))
            ).delete(synchronize_session=False)

        # Pedidos de pedigree entre tutores em que esta pessoa participa (como pessoa ou por um pet dela).
        condicao = or_(
            LineageRequest.solicitante_user_id == user_id,
            LineageRequest.solicitado_user_id == user_id,
        )
        if pet_ids:
            condicao = or_(
                condicao,
                LineageRequest.filhote_pet_id.in_(pet_ids),
                LineageRequest.ascendente_pet_id.in_(pet_ids),
            )
        db.query(LineageRequest).filter(condicao).delete(synchronize_session=False)

        db.query(Testimonial).filter(Testimonial.user_id == user_id).delete(synchronize_session=False)
        db.query(UserPhoto).filter(UserPhoto.user_id == user_id).delete(synchronize_session=False)

        # Pets (com vacinas, prontuário, contatos de cuidado e pedigree), anúncios e a conta,
        # pelas regras de cascata do modelo.
        db.delete(user)
        db.commit()
        return True
    except Exception:
        db.rollback()
        raise
