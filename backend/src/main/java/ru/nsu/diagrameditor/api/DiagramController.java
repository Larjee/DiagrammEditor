package ru.nsu.diagrameditor.api;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import ru.nsu.diagrameditor.model.Block;
import ru.nsu.diagrameditor.model.ComponentSet;
import ru.nsu.diagrameditor.model.Connector;
import ru.nsu.diagrameditor.model.Diagram;
import ru.nsu.diagrameditor.model.EditMode;
import ru.nsu.diagrameditor.model.Schema;
import ru.nsu.diagrameditor.repository.ResourceRepository;
import ru.nsu.diagrameditor.repository.SchemaFile;
import ru.nsu.diagrameditor.service.DiagramEditor;
import ru.nsu.diagrameditor.service.ResourceNotFoundException;

import java.util.List;

@RestController
@RequestMapping("/api")
public class DiagramController {

    private final DiagramEditor editor;
    private final ResourceRepository resources;

    public DiagramController(DiagramEditor editor, ResourceRepository resources) {
        this.editor = editor;
        this.resources = resources;
    }

    @GetMapping("/component-sets")
    public List<String> getComponentSets() {
        return resources.getComponentSets().stream().map(ComponentSet::getName).toList();
    }

    @GetMapping("/schemas")
    public List<String> getSchemas() {
        return resources.getSchemas().stream().map(Schema::getName).toList();
    }

    @GetMapping("/schemas/{name}")
    public SchemaFile getSchemaRules(@PathVariable String name) {
        return resources.loadSchemaRules(name)
                .orElseThrow(() -> new ResourceNotFoundException("Schema '" + name + "' is invalid or unavailable"));
    }

    @GetMapping("/diagram")
    public DiagramResponse getDiagram() {
        return DiagramResponse.from(editor.getDiagram());
    }

    @PostMapping("/diagram")
    @ResponseStatus(HttpStatus.CREATED)
    public DiagramResponse createDiagram(@RequestBody CreateDiagramRequest request) {
        Diagram diagram = editor.createDiagram(request.componentSet(), request.schema());
        return DiagramResponse.from(diagram);
    }

    @DeleteMapping("/diagram")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteDiagram() {
        editor.deleteDiagram();
    }

    @PostMapping("/diagram/open")
    public DiagramResponse openDiagram(@RequestBody OpenDiagramRequest request) {
        return DiagramResponse.from(editor.openDiagram(request.path()));
    }

    @PostMapping("/diagram/save")
    public DiagramResponse saveDiagram(@RequestBody SaveDiagramRequest request) {
        return DiagramResponse.from(editor.saveDiagram(request.path(), request.overwrite()));
    }

    @PutMapping("/diagram/component-set")
    public DiagramResponse selectComponentSet(@RequestBody SelectComponentSetRequest request) {
        return DiagramResponse.from(editor.setComponentSet(request.componentSet()));
    }

    @PutMapping("/diagram/schema")
    public DiagramResponse selectSchema(@RequestBody SelectSchemaRequest request) {
        return DiagramResponse.from(editor.setSchema(request.schema(), request.validateExisting()));
    }

    public record CreateDiagramRequest(String componentSet, String schema) {
    }

    public record OpenDiagramRequest(String path) {
    }

    public record SaveDiagramRequest(String path, boolean overwrite) {
    }

    public record SelectComponentSetRequest(String componentSet) {
    }

    public record SelectSchemaRequest(String schema, boolean validateExisting) {
    }

    public record DiagramResponse(
            String name,
            String filePath,
            String componentSet,
            String schema,
            EditMode mode,
            List<String> blockTypes,
            List<String> connectorTypes,
            List<BlockResponse> blocks,
            List<ConnectorResponse> connectors
    ) {
        static DiagramResponse from(Diagram diagram) {
            ComponentSet set = diagram.getComponentSet();
            String schema = diagram.getSchema() == null ? null : diagram.getSchema().getName();
            List<BlockResponse> blocks = diagram.getComponents().stream()
                    .filter(Block.class::isInstance)
                    .map(component -> BlockResponse.from((Block) component))
                    .toList();
            List<ConnectorResponse> connectors = diagram.getComponents().stream()
                    .filter(Connector.class::isInstance)
                    .map(component -> ConnectorResponse.from((Connector) component))
                    .toList();
            return new DiagramResponse(diagram.getName(), diagram.getFilePath(), set.getName(), schema,
                    diagram.getMode(), set.getBlockTypes(), set.getConnectorTypes(), blocks, connectors);
        }
    }
}
