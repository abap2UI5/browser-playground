CLASS zcl_pg_bridge DEFINITION PUBLIC
  INHERITING FROM z2ui5_cl_ui5_http_handler
  FINAL CREATE PRIVATE.

  PUBLIC SECTION.

    "! What one roundtrip answers: the three fields the runtime worker reads.
    TYPES:
      BEGIN OF ty_s_answer,
        body          TYPE string,
        status_code   TYPE i,
        status_reason TYPE string,
      END OF ty_s_answer.

    "! One abap2UI5 roundtrip, with the browser standing in for the ICF.
    "!
    "! On a real system z2ui5_cl_ui5_http_handler=>run( ) reads the request off
    "! an if_http_server and writes the answer back to it. There is no server
    "! object here and nothing to write to, but the framework's request handling
    "! does not need one: _main( ) is a class method over a plain structure in
    "! and a plain structure out. So the playground hands it the JSON the
    "! frontend POSTed and returns what comes back.
    "!
    "! _main( ) and its result type are the handler's protected section - its
    "! internal API, open to a subclass by the framework's rule that every
    "! global class is open. Hence the bridge is a subclass, and answers in a
    "! type of its own rather than the handler's protected ty_s_http_res.
    "!
    "! Everything the ICF layer adds around it is either irrelevant on a static
    "! page (compression, stateful sessions, the sap-contextid header dance) or
    "! already guaranteed by it: the CSRF gate exists to reject a cross-origin
    "! POST, and here there is no origin to cross - the request never leaves the
    "! browser.
    "!
    "! @parameter iv_body | the POST body, i.e. { "value": { ... } }
    "! @parameter result | body, status code and reason, as the handler built them
    CLASS-METHODS post
      IMPORTING
        !iv_body      TYPE string
      RETURNING
        VALUE(result) TYPE ty_s_answer.

  PROTECTED SECTION.
  PRIVATE SECTION.
ENDCLASS.


CLASS zcl_pg_bridge IMPLEMENTATION.

  METHOD post.

    DATA(ls_req) = VALUE ty_s_http_req(
        method = `POST`
        path   = `/`
        body   = iv_body ).

    DATA(ls_res) = _main( ls_req ).

    result-body          = ls_res-body.
    result-status_code   = ls_res-status_code.
    result-status_reason = ls_res-status_reason.

  ENDMETHOD.

ENDCLASS.
